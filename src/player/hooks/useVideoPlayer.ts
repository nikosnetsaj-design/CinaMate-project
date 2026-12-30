import { useRef, useState, useEffect, useCallback } from 'react';
import Hls from 'hls.js';
import type { QualityLevel, AudioTrack, MediaContent, NetworkQuality } from '../types';
import { getPlaybackPrefs, normaliseLang, setPlaybackPrefs } from '../services/playbackPrefs';
import {
  describeFailure, describeLiveEnd, describeMediaError, describeUnreadable, isSilence, serverAnswers,
  type PlayerFailure,
} from '../services/playerErrors';
import { getTitleTracks, rememberTitleTracks } from '../services/titleTracks';
import { t } from "../../lib/i18n";

export type VideoPlayerOptions = {
  dataSaverMode?: boolean;
  startAtSec?: number;
  /**
   * Drives the adaptive buffer below. Read live, so a connection that
   * degrades mid-film re-tunes the buffer without reloading anything.
   */
  networkQuality?: NetworkQuality;
  // Origin (e.g. "https://cdn2.example.com") of the currently-active stream
  // host from useHostMonitor. When set and different from the content's own
  // manifest origin, every hls.js request gets transparently redirected
  // there — see the xhrSetup hook below for how this stays seamless.
  activeHostOrigin?: string | null;
  onProgress?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
};

const MAX_RETRIES = 5;

/**
 * Quanto video deve scorrere, dopo un inciampo, perché i tentativi si contino da
 * capo. Senza, cinque inciampi sparsi in una serata di diretta — ognuno superato
 * in due secondi — facevano dichiarare rotto un canale che andava.
 */
const RECOVERED_AFTER_SEC = 15;

/** In diretta, il ritardo oltre il quale riprendere dalla pausa vuol dire tornare al presente. */
const LIVE_DRIFT_SEC = 12;

const NATIVE_HLS = 'application/vnd.apple.mpegurl';

// ---------------------------------------------------------------------------
// Adaptive buffering.
//
// The instinct is "bad network → buffer less", and it is backwards. A forward
// buffer is the only thing standing between a dropout and a stall, so a weak
// connection wants the *largest* cap it can fill, not the smallest: the cap
// costs nothing when bandwidth can't reach it and saves the playback when a
// tunnel or a lift takes the link away for ten seconds. What a good connection
// buys instead is the freedom to hold less — faster seeks, less memory, and no
// megabytes fetched for a title that gets abandoned two minutes in.
//
// `backBufferLength` moves the other way: already-played segments are pure
// memory cost, worth keeping only when re-fetching them would be expensive.
//
// Data saver overrides all of it. Its whole point is not spending bytes
// speculatively, so it keeps the smallest buffer that still plays smoothly.
// ---------------------------------------------------------------------------
type BufferProfile = {
  maxBufferLength: number;
  maxMaxBufferLength: number;
  backBufferLength: number;
};

const BUFFER_PROFILES: Record<NetworkQuality, BufferProfile> = {
  offline: { maxBufferLength: 60, maxMaxBufferLength: 240, backBufferLength: 10 },
  poor: { maxBufferLength: 60, maxMaxBufferLength: 180, backBufferLength: 15 },
  good: { maxBufferLength: 30, maxMaxBufferLength: 90, backBufferLength: 30 },
  excellent: { maxBufferLength: 20, maxMaxBufferLength: 60, backBufferLength: 30 },
};

const DATA_SAVER_PROFILE: BufferProfile = {
  maxBufferLength: 15,
  maxMaxBufferLength: 30,
  backBufferLength: 10,
};

function bufferProfileFor(quality: NetworkQuality | undefined, dataSaver: boolean | undefined): BufferProfile {
  if (dataSaver) return DATA_SAVER_PROFILE;
  return BUFFER_PROFILES[quality ?? 'good'];
}

/**
 * The WebKit-only members iOS Safari exposes in place of the standard
 * Fullscreen and Picture-in-Picture APIs. Declared here rather than globally so
 * the non-standard surface stays visible where it is actually used.
 */
type WebkitVideoElement = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  webkitSetPresentationMode?: (mode: string) => void;
  webkitPresentationMode?: string;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => void;
};

/** Le due metà prefissate dell'API, che Safari ha tenuto più a lungo di tutti. */
type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};

/**
 * Se questo browser sa mettere *un elemento* a schermo intero.
 *
 * Si guardano le proprietà del documento e non un elemento vivo: al primo
 * render il video non è ancora attaccato, e un ref non fa ridisegnare nulla.
 * Su iPhone entrambe sono false — lì lo schermo intero di un `<div>` non
 * esiste, ed è il caso per cui la scena se lo fa da sé.
 */
function nativeFullscreenAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
}

// Swaps only the origin (protocol + host + port) of `originalUrl` for the
// one in `newOrigin`, keeping path/query/hash untouched. Falls back to the
// original URL if either string doesn't parse — malformed host config
// should never be able to break playback.
function rewriteOrigin(originalUrl: string, newOrigin: string): string {
  try {
    const original = new URL(originalUrl);
    const replacement = new URL(newOrigin);
    original.protocol = replacement.protocol;
    original.host = replacement.host;
    return original.toString();
  } catch {
    return originalUrl;
  }
}

export function useVideoPlayer(content: MediaContent | null, options: VideoPlayerOptions = {}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const retryCountRef = useRef(0);
  /** I secondi scorsi dall'ultimo tentativo — vedi RECOVERED_AFTER_SEC. */
  const playedSinceRetryRef = useRef(0);
  const attachRef = useRef<() => void>(() => {});
  // Read inside the xhrSetup callback below — kept in a ref (rather than a
  // dependency of the attach effect) so switching hosts never tears down
  // and recreates the Hls instance; only the next request onward is
  // redirected.
  const activeOriginRef = useRef<string | null>(options.activeHostOrigin ?? null);
  /** Vero quando l'indirizzo l'ha in mano il `<video>` e non hls.js: file video, o HLS nativo. */
  const isNativeRef = useRef(false);
  /** L'ultimo punto visto di questa sorgente: è da lì che si riparte dopo un errore. */
  const positionRef = useRef(0);

  // The `<video>` event listeners are attached once, for the life of the hook,
  // so they must not close over `options` directly: the caller passes a fresh
  // object literal on every render, and the listeners would keep calling the
  // callbacks from the very first one. That made `onProgress` save the playhead
  // under whichever title was selected when the player first mounted, and
  // `onEnded` navigate to *that* title's next episode. Reading through a ref
  // that is refreshed on every render keeps them current.
  const optionsRef = useRef(options);
  // Per ricordare la traccia audio sul titolo giusto quando la scegli.
  const contentIdRef = useRef(content?.id);
  contentIdRef.current = content?.id;
  optionsRef.current = options;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [currentLevel, setCurrentLevelState] = useState(-1); // -1 = auto (adaptive)
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [currentAudioTrack, setCurrentAudioTrackState] = useState(-1);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [failure, setFailure] = useState<PlayerFailure | null>(null);
  const [isPiP, setIsPiP] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  /** Lo schermo pieno fatto da noi, quando il browser non ha quello vero. */
  const [inPageFullscreen, setInPageFullscreen] = useState(false);
  /** Fra l'indirizzo dato e il primo fotogramma: non è uno stallo della rete, è l'attesa. */
  const [isStarting, setIsStarting] = useState(true);

  // Keyed on the address and the episode as well as the id: the same title can
  // change source — a pattern resolving to a different host, a download, another
  // version, the next episode — and keying on the id alone left hls.js attached
  // to the address it was first given, so the new one was never loaded.
  const sourceKey = content ? `${content.id}|${content.part ?? ''}|${content.manifestUrl}` : '';
  const sourceKeyRef = useRef(sourceKey);
  sourceKeyRef.current = sourceKey;
  const attachedKeyRef = useRef('');

  /**
   * Azzerati mentre si disegna, non in un effetto dopo.
   *
   * Tempo e durata appartengono a una sorgente. Lasciandoli in piedi per un solo
   * disegno, chi li legge vedeva il titolo nuovo con il tempo di quello appena
   * finito: il 100 %. E segnava come «Visto» un film mai cominciato.
   */
  const [measuredKey, setMeasuredKey] = useState(sourceKey);
  if (measuredKey !== sourceKey) {
    setMeasuredKey(sourceKey);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setLevels([]);
    setCurrentLevelState(-1);
    setAudioTracks([]);
    setCurrentAudioTrackState(-1);
    setIsBuffering(false);
    setIsStarting(true);
    setFailure(null);
  }

  // Attach HLS / native source whenever the content changes.
  useEffect(() => {
    const video = videoRef.current;
    const media = content;
    attachedKeyRef.current = sourceKey;
    if (!video || !media) return;

    retryCountRef.current = 0;
    // Una diretta parte da adesso: non ha un punto a cui tornare.
    positionRef.current = media.live ? 0 : (options.startAtSec ?? 0);

    // L'indirizzo non c'è ancora — si sta cercando. La scena aspetta.
    if (!media.manifestUrl) {
      setIsPlaying(false);
      return;
    }

    const isFile = media.format === 'file';
    let retryTimer = 0;
    let closed = false;
    const startPoint = () => (media.live ? 0 : positionRef.current);
    /** Il primo silenzio del server si gestisce a parte, una volta sola — vedi `otherWay`. */
    let silenceHandled = false;
    /** Che cosa aveva detto hls.js prima di lasciare il posto al browser. */
    let beforeNative: PlayerFailure | null = null;
    /** Il browser è riuscito dove hls.js non poteva: da lì in poi si resta con lui. */
    let nativeStarted = false;
    const again = () => (nativeStarted ? attachDirect() : attach());

    function detach() {
      window.clearTimeout(retryTimer);
      hlsRef.current?.destroy();
      hlsRef.current = null;
      if (!isNativeRef.current) return;
      isNativeRef.current = false;
      // Un `src` lasciato lì tiene aperta la connessione anche a pagina
      // cambiata, e un abbonamento che ne concede una sola rifiuterebbe la
      // prossima cosa che si guarda.
      video?.removeAttribute('src');
      video?.load();
    }

    const fail = (described: PlayerFailure, reason: string) => {
      setIsStarting(false);
      setFailure(described);
      optionsRef.current.onError?.(reason);
    };

    /**
     * A failure that waiting cannot fix is reported at once instead of after five
     * rounds of backoff: retrying a 404 five times only means twenty seconds of
     * staring at a black rectangle before being told the same thing.
     */
    const retryOrFail = (described: PlayerFailure, recover: () => void, reason: string) => {
      if (!described.transient || retryCountRef.current >= MAX_RETRIES) {
        fail(described, described.transient ? 'max_retries_exceeded' : reason);
        return;
      }
      retryCountRef.current += 1;
      playedSinceRetryRef.current = 0;
      window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(recover, Math.min(1000 * 2 ** retryCountRef.current, 8000));
    };

    /**
     * Il server tace: o non c'è, o risponde senza dare ai siti il permesso di
     * leggerlo (CORS). Per hls.js è la stessa cosa — un errore senza numero — ma
     * non per chi guarda: nel secondo caso aspettare non serve a niente.
     *
     * Prima si lascia provare il lettore del browser, che quel permesso non lo
     * chiede; se non sa farlo, si domanda al server solo se è vivo.
     */
    const otherWay = async (described: PlayerFailure) => {
      if (!beforeNative && video.canPlayType(NATIVE_HLS)) {
        beforeNative = described;
        attachDirect();
        return;
      }
      const answers = await serverAnswers(media.manifestUrl);
      if (closed) return;
      if (answers) fail(describeUnreadable(), 'unreadable');
      else retryOrFail(described, attach, 'unreachable');
    };

    /** L'indirizzo dato direttamente al `<video>`. */
    function attachDirect() {
      if (!video || !media) return;
      detach();
      isNativeRef.current = true;
      // Safari plays HLS natively — there's no request-interception hook
      // available here (that's entirely inside the OS media engine), so
      // this path can only redirect via a full src reload later (see the
      // effect below), not seamlessly like the hls.js path.
      const origin = activeOriginRef.current;
      video.src = origin ? rewriteOrigin(media.manifestUrl, origin) : media.manifestUrl;
      if (startPoint() > 0) video.currentTime = startPoint();
    }

    // `video`/`media` are re-bound to locals inside attach() because
    // TypeScript does not carry null-narrowing from the outer closure into a
    // nested function declaration.
    function attach() {
      const v = video as HTMLVideoElement;
      const c = media as MediaContent;

      detach();

      if (isFile) {
        attachDirect();
      } else if (Hls.isSupported()) {
        let manifestRead = false;
        const hls = new Hls({
          ...bufferProfileFor(optionsRef.current.networkQuality, optionsRef.current.dataSaverMode),
          capLevelToPlayerSize: true,
          // Seamless host failover: hls.js resolves every playlist/segment
          // URL against the manifest's own origin, but xhrSetup fires
          // *before* the request is actually opened, so re-opening the XHR
          // here with a different origin redirects the request without
          // hls.js ever knowing — buffer, level, and playback position are
          // completely undisturbed. Requires the mirrored hosts to serve
          // byte-identical content at the same paths.
          xhrSetup: (xhr, url) => {
            const origin = activeOriginRef.current;
            if (origin) xhr.open('GET', rewriteOrigin(url, origin), true);
          },
        });
        hlsRef.current = hls;
        // The real cap is applied on MANIFEST_PARSED, once the renditions are
        // known; this only makes sure data saver is in force for the very first
        // segment, before there is a ladder to choose from.
        if (optionsRef.current.dataSaverMode) hls.autoLevelCapping = 1;
        hls.loadSource(c.manifestUrl);
        hls.attachMedia(v);

        hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
          manifestRead = true;
          setLevels(
            data.levels.map((l, i) => ({
              id: String(i),
              height: l.height,
              bitrate: l.bitrate,
              label: labelForHeight(l.height, l.bitrate),
            }))
          );
          if (hls.audioTracks?.length) {
            setAudioTracks(
              hls.audioTracks.map((track, i) => ({
                id: String(i),
                language: track.lang || 'und',
                label: track.name || track.lang || t("player_useVideoPlayer.traccia", { v0: i + 1 }),
              }))
            );

            // The dub you always pick, picked for you. Without this, a series
            // whose tracks happen to start on the original language makes you
            // reopen the menu at the top of every single episode.
            // Prima la scelta fatta su questo titolo, poi quella generale.
            const wanted = normaliseLang(getTitleTracks(c.id).audioLang ?? getPlaybackPrefs().audioLang);
            if (wanted) {
              const match = hls.audioTracks.findIndex((t) => normaliseLang(t.lang) === wanted);
              if (match >= 0 && match !== hls.audioTrack) hls.audioTrack = match;
            }
          }

          // A ceiling on the adaptive ladder, kept across titles: on a metered
          // connection "never above 720p" is a decision made once, not one to
          // re-make every time something starts.
          applyLevelCap(hls, getPlaybackPrefs().maxHeight, optionsRef.current.dataSaverMode);

          if (startPoint() > 0) v.currentTime = startPoint();
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => setCurrentLevelState(data.level));
        hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_evt, data) => setCurrentAudioTrackState(data.id));

        // Automatic error handling + retry with exponential backoff, following
        // hls.js's recommended recovery pattern.
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (!data.fatal) return;
          const described = describeFailure(data, c.live);
          const started = v.readyState > 0;
          // Un canale che stava andando si riprende sempre allo stesso modo:
          // richiedendolo da capo. Anche davanti a un «non c'è» o un «vietato»,
          // che lì vogliono dire una finestra passata o un permesso scaduto.
          if (c.live && started) {
            retryOrFail({ ...described, transient: true }, attach, 'live');
            return;
          }
          // Con più host di riserva il silenzio di uno lo risolve il cambio di
          // host, che aspetta proprio questi tentativi.
          if (isSilence(data) && !started && !silenceHandled && !activeOriginRef.current) {
            silenceHandled = true;
            void otherWay(described);
            return;
          }
          retryOrFail(
            described,
            () => {
              // Senza playlist non c'è niente da riprendere: `startLoad` non la
              // richiede, e il lettore restava nero e zitto per sempre.
              if (!manifestRead) attach();
              else if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
              else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
              else attach();
            },
            data.details ?? 'fatal',
          );
        });
      } else if (v.canPlayType(NATIVE_HLS)) {
        attachDirect();
      } else {
        fail(
          {
            message: t("player_useVideoPlayer.questo_browser_non_sa"),
            hint: t("player_useVideoPlayer.serve_il_supporto_a"),
            transient: false,
          },
          'unsupported',
        );
      }
    }

    // Con hls.js attaccato gli errori del `<video>` li racconta lui; quando
    // l'indirizzo è del `<video>`, questo è l'unico posto in cui si vengono a sapere.
    const onMediaError = () => {
      if (!isNativeRef.current || !video.error) return;
      if (beforeNative && !nativeStarted) {
        // Nemmeno il browser ce l'ha fatta: vale il racconto di hls.js.
        void otherWay(beforeNative);
        return;
      }
      retryOrFail(describeMediaError(video.error, media.manifestUrl, isFile), again, `media_${video.error.code}`);
    };
    // Un canale non finisce: se la playlist dice che è finita, si è interrotto.
    const onLiveEnd = () => {
      if (media.live) retryOrFail(describeLiveEnd(), again, 'live_ended');
    };
    // Non tutti i browser accettano un punto di partenza dato prima di sapere
    // quanto è lungo il file: chi non l'ha accettato lo riceve adesso.
    const onMetadata = () => {
      if (isNativeRef.current && beforeNative) nativeStarted = true;
      const at = startPoint();
      if (isNativeRef.current && at > 0 && Math.abs(video.currentTime - at) > 1) video.currentTime = at;
    };
    video.addEventListener('error', onMediaError);
    video.addEventListener('ended', onLiveEnd);
    video.addEventListener('loadedmetadata', onMetadata);

    // «Riprova» e il ritorno della rete ricominciano da zero, silenzi compresi.
    attachRef.current = () => {
      silenceHandled = false;
      beforeNative = null;
      nativeStarted = false;
      attach();
    };
    attach();

    return () => {
      closed = true;
      video.removeEventListener('error', onMediaError);
      video.removeEventListener('ended', onLiveEnd);
      video.removeEventListener('loadedmetadata', onMetadata);
      detach();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  // Native <video> event bindings.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Fra il disegno del titolo nuovo e l'aggancio della sua sorgente il
    // `<video>` parla ancora di quello vecchio: in quell'istante non si ascolta.
    const stale = () => attachedKeyRef.current !== sourceKeyRef.current;

    const onTimeUpdate = () => {
      if (stale()) return;
      if (video.readyState > 0) {
        const step = video.currentTime - positionRef.current;
        if (step > 0 && step < 2) playedSinceRetryRef.current += step;
        if (playedSinceRetryRef.current > RECOVERED_AFTER_SEC) retryCountRef.current = 0;
        positionRef.current = video.currentTime;
      }
      setCurrentTime(video.currentTime);
      optionsRef.current.onProgress?.(video.currentTime, video.duration || 0);
    };
    // Una diretta dichiara una durata infinita: per chi legge i numeri è «non si sa».
    const onDurationChange = () => {
      if (!stale()) setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    };
    const onProgress = () => {
      if (!stale() && video.buffered.length) setBufferedEnd(video.buffered.end(video.buffered.length - 1));
    };
    const onWaiting = () => setIsBuffering(true);
    const onReady = () => {
      if (!stale()) setIsStarting(false);
    };
    const onPlaying = () => {
      onReady();
      setIsBuffering(false);
      setIsPlaying(true);
    };
    const onPauseEvt = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      if (!stale()) optionsRef.current.onEnded?.();
    };
    const onEnterPiP = () => setIsPiP(true);
    const onLeavePiP = () => setIsPiP(false);
    const onVolumeChange = () => {
      setVolumeState(video.volume);
      setMuted(video.muted);
    };
    const onRateChange = () => setPlaybackRateState(video.playbackRate);
    const onFsChange = () =>
      setIsFullscreen(!!(document.fullscreenElement ?? (document as WebkitDocument).webkitFullscreenElement));
    // iOS never sets document.fullscreenElement, so its own begin/end events
    // are the only way to know the OS player was dismissed.
    const onWebkitBegin = () => setIsFullscreen(true);
    const onWebkitEnd = () => setIsFullscreen(false);

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('durationchange', onDurationChange);
    video.addEventListener('progress', onProgress);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('canplay', onReady);
    // Il browser ha smesso di scaricare di sua volontà (risparmio energetico,
    // avvio automatico vietato): aspetta un tocco, non la rete.
    video.addEventListener('suspend', onReady);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPauseEvt);
    video.addEventListener('ended', onEnded);
    video.addEventListener('enterpictureinpicture', onEnterPiP);
    video.addEventListener('leavepictureinpicture', onLeavePiP);
    video.addEventListener('volumechange', onVolumeChange);
    video.addEventListener('ratechange', onRateChange);
    document.addEventListener('fullscreenchange', onFsChange);
    video.addEventListener('webkitbeginfullscreen', onWebkitBegin);
    video.addEventListener('webkitendfullscreen', onWebkitEnd);

    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('durationchange', onDurationChange);
      video.removeEventListener('progress', onProgress);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('suspend', onReady);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPauseEvt);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('enterpictureinpicture', onEnterPiP);
      video.removeEventListener('leavepictureinpicture', onLeavePiP);
      video.removeEventListener('volumechange', onVolumeChange);
      video.removeEventListener('ratechange', onRateChange);
      document.removeEventListener('fullscreenchange', onFsChange);
      video.removeEventListener('webkitbeginfullscreen', onWebkitBegin);
      video.removeEventListener('webkitendfullscreen', onWebkitEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preferences that belong to *you*, not to a title: volume, mute and speed
  // are applied to every new element, so the fifth episode of an evening starts
  // exactly like the fourth ended. Written back below, so a change made here
  // teaches the next title too.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const prefs = getPlaybackPrefs();
    video.volume = prefs.volume;
    video.muted = prefs.muted;
    // Anche come valore di partenza: ogni sorgente nuova riporta il `<video>` a
    // `defaultPlaybackRate`. E una diretta va alla sua velocità, che è una sola.
    video.defaultPlaybackRate = content?.live ? 1 : prefs.playbackRate;
    video.playbackRate = video.defaultPlaybackRate;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  /**
   * Comes back by itself when the connection does.
   *
   * Without this, a tunnel or a lift ends the evening: the backoff chain runs
   * out while there is genuinely no network, and what is left is a dead player
   * that needed a manual retry at the exact moment the network returned on its
   * own. The listener costs nothing and turns the most common failure of mobile
   * viewing into a two-second pause.
   */
  useEffect(() => {
    const onOnline = () => {
      const hls = hlsRef.current;
      retryCountRef.current = 0;
      if (hls?.levels.length) {
        setFailure(null);
        hls.startLoad();
      } else if (hls || videoRef.current?.error) {
        // Ferma prima di cominciare, o rotta: si riattacca, da dove si era.
        setFailure(null);
        attachRef.current();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Keep the ref xhrSetup reads in sync. A ref (not a dependency of the
  // attach effect) so switching hosts mid-stream never destroys/recreates
  // the Hls instance — see the xhrSetup comment above.
  useEffect(() => {
    activeOriginRef.current = options.activeHostOrigin ?? null;
  }, [options.activeHostOrigin]);

  // Re-tune the buffer when the connection changes. Mutating `hls.config` in
  // place is what makes this seamless: the buffer and stream controllers read
  // these three values on every tick, so the new caps take effect from the
  // next segment onward with nothing torn down and no reload.
  const [bufferProfile, setBufferProfile] = useState<BufferProfile>(() =>
    bufferProfileFor(options.networkQuality, options.dataSaverMode)
  );
  useEffect(() => {
    const profile = bufferProfileFor(options.networkQuality, options.dataSaverMode);
    setBufferProfile(profile);
    const hls = hlsRef.current;
    if (!hls) return;
    hls.config.maxBufferLength = profile.maxBufferLength;
    hls.config.maxMaxBufferLength = profile.maxMaxBufferLength;
    hls.config.backBufferLength = profile.backBufferLength;
  }, [options.networkQuality, options.dataSaverMode]);

  // Native-Safari fallback: no request-interception hook exists for the
  // OS media engine, so the only way to redirect it is a full source
  // reload. This does cause a brief stall — unlike the hls.js path above,
  // true seamlessness isn't possible here — but it's still far better than
  // getting stuck on a dead host. Position and play state are preserved.
  useEffect(() => {
    const video = videoRef.current;
    const origin = options.activeHostOrigin;
    if (!video || !content?.manifestUrl || !origin || !isNativeRef.current) return;
    const rewritten = rewriteOrigin(content.manifestUrl, origin);
    if (rewritten === video.src) return;
    const wasPlaying = !video.paused;
    const resumeAt = video.currentTime;
    video.src = rewritten;
    video.currentTime = resumeAt;
    if (wasPlaying) video.play().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.activeHostOrigin, content?.id]);

  const liveRef = useRef(false);
  liveRef.current = !!content?.live;
  const play = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    // Riprendere una diretta vuol dire tornare al presente, non al punto in cui
    // il telefono è squillato: «In diretta» deve restare vero.
    if (liveRef.current && video.paused) {
      const seekable = video.seekable.length ? video.seekable.end(video.seekable.length - 1) - LIVE_DRIFT_SEC / 2 : 0;
      const now = hlsRef.current?.liveSyncPosition ?? seekable;
      if (now - video.currentTime > LIVE_DRIFT_SEC) video.currentTime = now;
    }
    video.play().catch(() => {
      // Autoplay can be blocked by the browser — the play button remains available.
    });
  }, []);
  const pause = useCallback(() => videoRef.current?.pause(), []);
  const togglePlay = useCallback(() => (isPlaying ? pause() : play()), [isPlaying, play, pause]);

  const seek = useCallback((sec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(sec, video.duration || sec));
  }, []);
  const seekBy = useCallback((deltaSec: number) => {
    if (videoRef.current) seek(videoRef.current.currentTime + deltaSec);
  }, [seek]);

  // Each of these writes the preference as well as the element: the value is
  // saved where it was decided, so nothing has to remember to mirror it later.
  const setVolume = useCallback((v: number) => {
    if (!videoRef.current) return;
    videoRef.current.volume = v;
    // Nudging the slider up from silence is how people unmute; leaving `muted`
    // set would make that move do nothing at all.
    if (v > 0 && videoRef.current.muted) videoRef.current.muted = false;
    setPlaybackPrefs({ volume: v, muted: videoRef.current.muted });
  }, []);
  const toggleMute = useCallback(() => {
    if (!videoRef.current) return;
    videoRef.current.muted = !videoRef.current.muted;
    setPlaybackPrefs({ muted: videoRef.current.muted });
  }, []);
  const setPlaybackRate = useCallback((rate: number) => {
    if (!videoRef.current) return;
    videoRef.current.playbackRate = rate;
    setPlaybackPrefs({ playbackRate: rate });
  }, []);

  // Quality change is seamless: hls.js swaps the level without reloading the video.
  const setQualityLevel = useCallback((levelId: number) => {
    if (hlsRef.current) hlsRef.current.currentLevel = levelId;
  }, []);
  const setAudioTrack = useCallback((id: number) => {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.audioTrack = id;
    // Remembered by language rather than by index: track 2 is a different dub
    // on every title, but "italiano" is the same answer everywhere.
    const lang = hls.audioTracks?.[id]?.lang;
    if (lang) {
      setPlaybackPrefs({ audioLang: normaliseLang(lang) });
      rememberTitleTracks(contentIdRef.current, { audioLang: normaliseLang(lang) });
    }
  }, []);
  const setDataSaver = useCallback((enabled: boolean) => {
    if (hlsRef.current) applyLevelCap(hlsRef.current, getPlaybackPrefs().maxHeight, enabled);
  }, []);

  /** Ceiling on automatic quality, kept for every title until changed. */
  const setMaxHeight = useCallback((height: number | null) => {
    setPlaybackPrefs({ maxHeight: height });
    if (hlsRef.current) applyLevelCap(hlsRef.current, height, optionsRef.current.dataSaverMode);
  }, []);

  // ---------------------------------------------------------------------
  // Fullscreen and Picture in Picture, with the WebKit paths iPhones need.
  //
  // iOS Safari implements neither standard API: `Element.requestFullscreen`
  // does not exist there at all, and `document.pictureInPictureEnabled` is
  // false. Both buttons therefore did nothing on an iPhone, leaving only the
  // in-page mini player — which is plain CSS and works anywhere. The WebKit
  // equivalents live on the <video> element instead of on a container, so
  // fullscreen on iOS hands over to the OS player rather than blowing up our
  // own shell; that is the only fullscreen iOS offers.
  // ---------------------------------------------------------------------
  /**
   * Torna com'è andata, invece di ingoiare tutto.
   *
   * Il `catch` muto era il difetto: l'immagine nell'immagine ha bisogno di un
   * video che stia già suonando — su un elemento senza sorgente il browser
   * rifiuta — e chi premeva vedeva un pulsante che non fa niente, senza sapere
   * se fosse rotto lui o il telefono. Chi chiama può dirlo.
   */
  const togglePiP = useCallback(async (): Promise<'ok' | 'non-supportato' | 'non-ora'> => {
    const video = videoRef.current as WebkitVideoElement | null;
    if (!video) return 'non-ora';
    try {
      if (document.pictureInPictureEnabled) {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
        return 'ok';
      }
      if (video.webkitSupportsPresentationMode?.('picture-in-picture')) {
        const next = video.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture';
        video.webkitSetPresentationMode?.(next);
        return 'ok';
      }
      return 'non-supportato';
    } catch {
      // Rifiutata: quasi sempre perché non c'è ancora niente da riprodurre —
      // `readyState` a zero — oppure perché il gesto non è stato riconosciuto.
      return video.readyState === 0 ? 'non-ora' : 'non-supportato';
    }
  }, []);

  /**
   * Schermo pieno, e il fatto che su un telefono Apple non esista.
   *
   * Su iPhone l'API di schermo intero **non c'è per gli elementi**: Safari la
   * concede solo al video nudo, con `webkitEnterFullscreen`, e solo dopo che il
   * video ha una sorgente caricata. Su una scena ancora ferma quella chiamata
   * lancia e basta, il `catch` la ingoiava, e il pulsante sembrava rotto perché
   * *non faceva niente* — che è esattamente come lo si vive.
   *
   * Quindi lo schermo pieno diventa una cosa che possiamo garantire noi: se il
   * browser ha l'API vera la usa, altrimenti la scena si prende la pagina —
   * `position: fixed`, tutto lo schermo, i nostri comandi ancora addosso. Non è
   * un ripiego povero: le regole di scena bassa scritte in `player.css`
   * misurano il riquadro, quindi a schermo pieno il lettore si ridisegna da
   * solo alla nuova altezza. E i comandi restano i nostri — episodi,
   * sottotitoli, maratona — che nel lettore di sistema sparirebbero tutti.
   */
  const toggleFullscreen = useCallback(async (container?: HTMLElement | null) => {
    const el = (container || videoRef.current) as FullscreenElement | null;
    if (!el) return;
    try {
      const doc = document as WebkitDocument;
      const active = doc.fullscreenElement ?? doc.webkitFullscreenElement;
      if (active) {
        await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
        return;
      }
      if (nativeFullscreenAvailable()) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
          return;
        }
        if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
          return;
        }
      }
      setInPageFullscreen((v) => !v);
    } catch {
      // Il browser ha rifiutato (fuori da un gesto, o per sua politica): invece
      // di restare senza niente, la scena si prende la pagina lo stesso.
      setInPageFullscreen((v) => !v);
    }
  }, []);

  /**
   * Lo schermo pieno «nostro» tiene ferma la pagina sotto: senza, su un
   * telefono si scorre dietro alla scena e si torna a vedere la libreria
   * mentre il film va.
   */
  useEffect(() => {
    if (!inPageFullscreen) return;
    const body = document.body;
    const previous = body.style.overflow;
    body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInPageFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [inPageFullscreen]);

  /** Whether this browser can do it at all, so the UI can hide what it can't. */
  // Come per lo schermo intero: si guardano il documento e il *prototipo*, non
  // un elemento vivo. `videoRef.current` al primo render è ancora `null`, e un
  // ref non fa ridisegnare niente: il pulsante poteva mancare all'apertura e
  // comparire dopo, senza che nulla lo spiegasse.
  const pipSupported =
    typeof document !== 'undefined' &&
    (!!document.pictureInPictureEnabled ||
      (typeof HTMLVideoElement !== 'undefined' &&
        typeof (HTMLVideoElement.prototype as WebkitVideoElement).webkitSupportsPresentationMode ===
          'function'));
  // Sempre: quando l'API vera non c'è, lo schermo pieno lo fa la scena da sé.
  // Prima si guardava `videoRef.current`, che al primo render è ancora `null` —
  // e un ref non fa ridisegnare niente, quindi su un telefono il pulsante
  // poteva restare nascosto proprio all'apertura, cioè quando serve.
  const fullscreenSupported = true;

  const retryPlayback = useCallback(() => {
    retryCountRef.current = 0;
    setFailure(null);
    setIsStarting(true);
    attachRef.current();
  }, []);

  // Seconds of playable video already downloaded ahead of the playhead, and
  // how much the current profile is aiming for — the pair is what makes the
  // adaptive buffer legible in the UI instead of an invisible tuning knob.
  const bufferHealthSec = Math.max(0, bufferedEnd - currentTime);

  return {
    videoRef,
    isPlaying, isBuffering, isStarting, currentTime, duration, bufferedEnd,
    bufferHealthSec, bufferTargetSec: bufferProfile.maxBufferLength,
    levels, currentLevel, audioTracks, currentAudioTrack,
    // Per chi guarda l'icona è una cosa sola: o la scena è tutto lo schermo o
    // non lo è. Da dove venga — l'API del browser o la nostra — non riguarda
    // chi preme il pulsante.
    volume, muted, playbackRate, isPiP,
    isFullscreen: isFullscreen || inPageFullscreen,
    inPageFullscreen,
    // `error` stays a plain string for every caller that only wants to know
    // *whether* something broke; `failure` carries the diagnosis.
    error: failure?.message ?? null,
    failure,
    play, pause, togglePlay, seek, seekBy,
    setVolume, toggleMute, setPlaybackRate,
    setQualityLevel, setAudioTrack, setDataSaver, setMaxHeight,
    togglePiP, toggleFullscreen, retryPlayback,
    pipSupported, fullscreenSupported,
  };
}

/**
 * Applies the quality ceiling to hls.js's automatic ladder.
 *
 * Data saver is not a separate mechanism but the strictest possible ceiling, so
 * the two are resolved here together — otherwise turning data saver off would
 * silently discard a 720p ceiling the user had also set.
 */
function applyLevelCap(hls: Hls, maxHeight: number | null, dataSaver: boolean | undefined) {
  if (dataSaver) {
    hls.autoLevelCapping = 1;
    return;
  }
  if (!maxHeight) {
    hls.autoLevelCapping = -1;
    return;
  }
  // The highest rung that still fits under the ceiling; if every rendition is
  // above it, the smallest one is the honest answer.
  let best = -1;
  let bestHeight = -1;
  hls.levels.forEach((level, index) => {
    if (level.height <= maxHeight && level.height > bestHeight) {
      best = index;
      bestHeight = level.height;
    }
  });
  if (best === -1 && hls.levels.length > 0) {
    best = hls.levels.reduce((lowest, level, index, all) => (level.height < all[lowest].height ? index : lowest), 0);
  }
  hls.autoLevelCapping = best;
}

// A media playlist without EXT-X-STREAM-INF (a single-rendition source, which
// is what a hand-rolled manifest usually is) carries no resolution at all, and
// hls.js reports height 0. Labelling that "0p" reads like a broken stream, so
// fall back to the bitrate — the one thing such a rendition does declare.
function labelForHeight(h: number, bitrate: number): string {
  if (h >= 4320) return '8K';
  if (h >= 2160) return '4K';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h >= 480) return '480p';
  if (h > 0) return `${h}p`;
  return bitrate > 0 ? `${Math.round(bitrate / 1000)} kbps` : t("player_useVideoPlayer.unica");
}
