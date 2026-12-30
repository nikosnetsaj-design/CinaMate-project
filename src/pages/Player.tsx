import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useLibrary } from "../store/useLibrary";
import { useSagas } from "../store/useSagas";
import { usePlayerSources } from "../store/usePlayerSources";
import { usePlayerPrefs } from "../store/usePlayerPrefs";
import { searchesXtream, useXtream } from "../store/useXtream";
import { parentalRules, useParental } from "../store/useParental";
import { EmptyState } from "../components/EmptyState";
import { ExternalStage } from "../components/ExternalPlayers";
import { ErrorIcon } from "../components/icons";
import { useSettingsSheet } from "../store/useSettingsSheet";
import VideoPlayer from "../player/components/VideoPlayer";
import DownloadManagerUI from "../player/components/DownloadManagerUI";
import WatchPartyPanel from "../player/components/WatchPartyPanel";
import MarathonBar from "../player/components/MarathonBar";
import HostManagerPanel from "../player/components/HostManagerPanel";
import { useWatchParty } from "../player/hooks/useWatchParty";
import { useMarathonMode } from "../player/hooks/useMarathonMode";
import { useHostMonitor } from "../player/hooks/useHostMonitor";
import { getLifetimeStats } from "../player/services/statsAndHistory";
import { getOfflineSourceUrl } from "../player/services/downloadService";
import { WebSocketTransport } from "../player/services/watchPartyTransport";
import { buildPlayerCatalog, originOf, streamUrlOf } from "../player/fromLibrary";
import { recommendFromLibrary } from "../player/recommendFromLibrary";
import { resolvePlayable, type Resolution } from "../player/resolveSource";
import { outcomeMessage } from "../player/searchOnLinkHost";
import { chosenPosition } from "../lib/linkHost";
import { addressHere, canPlayHere, pageCanUse } from "../lib/xtream";
import { episodeLabel, followingEpisode, isEpisodic, isSeriesTitle, nextEpisode, type EpisodeRef } from "../lib/episodes";
import { useSourceAddresses } from "../player/sourceAddresses";
import { useLinkHosts } from "../store/useLinkHosts";
import { useWebViewer } from "../store/useWebViewer";
import { LinkHostPanel } from "../player/components/LinkHostPanel";
import { XtreamPanel } from "../player/components/XtreamPanel";
import { SourcePanel } from "../player/SourcePanel";
import { EMPTY_SOURCE } from "../store/usePlayerSources";
import type { MediaContent, Reaction } from "../player/types";
import type { PlaylistEntry } from "../player/components/EpisodesPanel";
import type { SeriesEpisode, SeriesEpisodesProps } from "../player/components/SeriesEpisodes";
import { getSeason, getTitleExtras, stillUrl } from "../lib/tmdb";
import { useSettings } from "../store/useSettings";
import "../player/styles/player.css";
import { useVisibleItems } from "../lib/useVisibleItems";
import { useVisibleInterval } from "../lib/useVisibleInterval";
import { REACTION_VOTE, reactionOf } from "../lib/reactions";
import { resumeLabel } from "../lib/continueWatching";
import { momentShareUrl, shareOrCopy } from "../lib/share";
import { voteWord } from "../lib/vote";
import { t } from "../lib/i18n";

const IDENTITY_KEY = "cinemate:player-identity";

/**
 * hls.js's own public test stream. Shown only when nothing on the shelf has a
 * source yet, so the controls, adaptive quality and host failover are all
 * demonstrably working before a single title of your own is wired up.
 */
const TEST_STREAM: MediaContent = {
  id: "cinemate-test-stream",
  type: "movie",
  title: t("Player.stream_di_test"),
  posterUrl: "",
  backdropUrl: "",
  durationSec: 0,
  manifestUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  audioTracks: [],
  subtitleTracks: [],
  skipMarkers: [],
};

type Panel = "sources" | "sites" | "xtream" | "downloads" | "party" | "hosts" | null;

const TABS: { id: Exclude<Panel, null>; label: string }[] = [
  { id: "sources", label: t("Player.sorgenti") },
  { id: "sites", label: t("Player.siti") },
  { id: "xtream", label: "Xtream" },
  { id: "downloads", label: "Download" },
  { id: "party", label: "Watch Party" },
  { id: "hosts", label: "Host" },
];

/**
 * Dove si è trovato un titolo, e per quale puntata lo si era chiesto.
 *
 * La puntata si tiene con la risposta perché il registro va avanti appena una è
 * quasi finita, mentre quella in scena è ancora la stessa.
 */
type Answer = Resolution & { position: EpisodeRef };

/** L'id della puntata successiva: è lo stesso titolo, quindi non gli basta il suo. */
const NEXT_EPISODE = "#successiva";

/** Oltre questo, chi aspetta merita di sapere perché. */
const LONG_WAIT_MS = 3000;

function useLongWait(waiting: boolean): boolean {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setLong(true), LONG_WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      setLong(false);
    };
  }, [waiting]);
  return waiting && long;
}

/**
 * Watch Party needs an id stable across reloads (so a refresh isn't a new
 * participant) but not an account — this app has none.
 *
 * Held in sessionStorage, which is per-tab, rather than localStorage, which is
 * per-browser. The default transport is BroadcastChannel, whose whole purpose is
 * syncing tabs of the same browser: with a shared id every tab looked like the
 * same participant, so each one discarded the others' play/pause as its own echo
 * and the room never worked in exactly the mode it ships in.
 */
function useStableId(): string {
  return useMemo(() => {
    try {
      const saved = sessionStorage.getItem(IDENTITY_KEY);
      if (saved) return saved;
    } catch {
      // Fall through and mint a fresh one.
    }
    const id = `u-${crypto.randomUUID().slice(0, 8)}`;
    try {
      sessionStorage.setItem(IDENTITY_KEY, id);
    } catch {
      // Best effort: an unpersisted id still works for this session.
    }
    return id;
  }, []);
}

export function Player() {
  const openSettings = useSettingsSheet((s) => s.open);
  const items = useVisibleItems();
  const sources = usePlayerSources((s) => s.sources);
  const patchSource = usePlayerSources((s) => s.patch);
  const sagas = useSagas((s) => s.sagas);
  const orders = useSagas((s) => s.orders);
  const sagaPrefs = useSagas((s) => s.prefs);
  const prefs = usePlayerPrefs();
  const userId = useStableId();
  const [searchParams, setSearchParams] = useSearchParams();

  const lookup = useCallback((itemId: string) => sources[itemId] ?? EMPTY_SOURCE, [sources]);

  // The three fields in Settings *and* the hosts from the panel below: both are
  // "where my videos live", and both are tried for every title.
  const addresses = useSourceAddresses();
  // The sites to ask when none of the above has the title. Tried last, and only
  // when the addresses came up empty — see resolveSource.ts.
  const linkHosts = useLinkHosts((s) => s.hosts);
  const openViewer = useWebViewer((s) => s.open);
  // The Xtream account, when «Riproduci» may use it. Its list answers for every
  // title on the shelf, so with one connected they all enter the catalogue.
  const account = useXtream((s) => (searchesXtream(s) ? s.account : null));

  const catalog = useMemo(
    () =>
      buildPlayerCatalog(
        items,
        lookup,
        { sagas, orders, preferredOrder: sagaPrefs.order },
        addresses,
        account !== null,
      ),
    [items, lookup, sagas, orders, sagaPrefs.order, addresses, account],
  );
  const playable = useMemo(() => (catalog.length ? catalog : [TEST_STREAM]), [catalog]);
  const playableIds = useMemo(() => new Set(catalog.map((c) => c.id)), [catalog]);

  // Opened from a "Guarda" button: start on that title instead of the first.
  const requestedId = searchParams.get("titolo");
  const [selectedId, setSelectedId] = useState<string | null>(requestedId);

  // Aperto da un momento condiviso (?t=): quel secondo vince sul segnalibro.
  // Vale solo per il titolo che il link nominava — passare al successivo deve
  // ripartire da dove eri, non dal minuto di un altro film.
  const requestedStartSec = Number(searchParams.get("t"));
  const startAtSec =
    requestedId && selectedId === requestedId && Number.isFinite(requestedStartSec) && requestedStartSec > 0
      ? requestedStartSec
      : null;

  // Senza un titolo scelto parte il primo che ha un indirizzo. Cercarne uno a
  // caso su Xtream no: vorrebbe dire scaricare un elenco per un film non chiesto.
  const baseContent =
    playable.find((c) => c.id === selectedId) ?? playable.find((c) => c.manifestUrl) ?? TEST_STREAM;

  // --- Finding a working address -------------------------------------------
  // The catalogue entry carries the *first* candidate. When that came from a
  // pattern it is a guess, so before playing we walk the candidates until one
  // answers — this is what lets you write an address once and have every title
  // resolve, and what makes the second and third slots act as fallbacks.
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  /** Il titolo per cui il pannello Xtream ha chiesto un elenco riscaricato. */
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const targetItem = items.find((i) => i.id === baseContent.id) ?? null;
  const answer = targetItem ? answers[targetItem.id] : undefined;
  const resolving = targetItem !== null && !answer;
  const resolvedUrl = answer && (answer.source?.url ?? null);
  /** Lo stesso indirizzo come lo può usare questa pagina: a volte passa dal ponte. */
  const reachableUrl =
    resolvedUrl && account && answer.source?.via === "xtream" ? addressHere(account, resolvedUrl) : resolvedUrl;
  const siteOutcome = answer?.site ?? null;

  const forget = useCallback((itemId: string) => {
    setAnswers((all) => {
      if (!all[itemId]) return all;
      const rest = { ...all };
      delete rest[itemId];
      return rest;
    });
  }, []);

  // Premere di nuovo «Guarda» è una domanda nuova anche sullo stesso titolo:
  // può essere per un'altra puntata.
  const { key: visit } = useLocation();
  useEffect(() => {
    if (!requestedId) return;
    setSelectedId(requestedId);
    forget(requestedId);
  }, [requestedId, visit, forget]);

  // What was already searched for is remembered, so switching between titles
  // doesn't re-probe the whole list every time. Adding an address invalidates
  // all of it: the answer "nothing responds" was true of the old list only.
  // The Link Hosts and the Xtream account do the same, for the same reason.
  const hideAdult = parentalRules(useParental()).enabled;
  useEffect(
    () => setAnswers((all) => (Object.keys(all).length ? {} : all)),
    [addresses, linkHosts, account, hideAdult],
  );

  // La puntata scritta nei pannelli, quando c'è, invece della prossima da vedere.
  const wanted = useMemo(
    () => (targetItem ? chosenPosition(targetItem, sources[targetItem.id]) : null),
    [targetItem, sources],
  );
  const pick = useXtream((s) => (targetItem ? s.picks[targetItem.id] : undefined));
  const tmdbApiKey = useSettings((st) => st.tmdbApiKey);

  useEffect(() => {
    if (!targetItem || !wanted || answer) return;
    const { id, tmdbId } = targetItem;
    const mediaType = isSeriesTitle(targetItem) ? "tv" : "movie";
    const controller = new AbortController();
    resolvePlayable(targetItem, lookup, addresses, {
      signal: controller.signal,
      linkHosts,
      position: wanted,
      xtream: account
        ? {
            account,
            pick,
            hideAdult,
            fresh: refreshing === id,
            originalTitle:
              tmdbId && tmdbApiKey
                ? async () => (await getTitleExtras(tmdbId, mediaType, tmdbApiKey)).originalTitle
                : undefined,
          }
        : undefined,
    })
      .catch((): Resolution => ({ source: null }))
      .then((found) => {
        if (controller.signal.aborted) return;
        setAnswers((all) => ({ ...all, [id]: { ...found, position: wanted } }));
        setRefreshing(null);
      });
    return () => controller.abort();
  }, [targetItem, wanted, answer, lookup, addresses, linkHosts, account, pick, hideAdult, refreshing, tmdbApiKey]);

  /** La puntata in scena, o quella che si sta cercando. Un film non ne ha. */
  const position = targetItem && isSeriesTitle(targetItem) ? (answer?.position ?? wanted) : null;
  const part = position ? episodeLabel(position) : undefined;
  // Con Xtream l'indirizzo del catalogo è solo un'ipotesi, e viene dopo: farlo
  // partire intanto vorrebbe dire cambiare video sotto gli occhi di chi guarda.
  const waiting = resolving && account !== null && !streamUrlOf(targetItem, lookup);

  const networkContent = useMemo<MediaContent>(() => {
    const next = answer?.xtream?.kind === "trovato" ? answer.xtream.next : null;
    return {
      ...baseContent,
      manifestUrl: reachableUrl ?? (waiting ? "" : baseContent.manifestUrl),
      format: answer?.source?.format,
      part,
      nextEpisode: next
        ? {
            id: `${baseContent.id}${NEXT_EPISODE}`,
            seasonNumber: next.season,
            episodeNumber: next.episode,
            title: `${baseContent.title} · ${episodeLabel(next)}`,
            durationSec: baseContent.durationSec,
            posterUrl: baseContent.posterUrl,
          }
        : undefined,
    };
  }, [baseContent, answer, reachableUrl, waiting, part]);

  // --- Offline playback -----------------------------------------------------
  // A completed download is played by handing hls.js a blob playlist built from
  // the stored segments, so every other feature (seeking, subtitles, skip
  // markers) keeps working unchanged. The blob URLs are revoked when the
  // selection changes, otherwise they'd pin the whole film in memory.
  const [offline, setOffline] = useState<{ contentId: string; url: string; revoke: () => void } | null>(null);
  const clearOffline = useCallback(() => {
    setOffline((current) => {
      current?.revoke();
      return null;
    });
  }, []);
  useEffect(() => clearOffline, [clearOffline]);

  const playOffline = useCallback(
    async (contentId: string, downloadId: string) => {
      const source = await getOfflineSourceUrl(downloadId);
      if (!source) return;
      setOffline((current) => {
        current?.revoke();
        return { contentId, url: source.url, revoke: source.revoke };
      });
      setSelectedId(contentId);
    },
    [],
  );

  const isOffline = offline?.contentId === networkContent.id;
  const content = useMemo(
    () => (isOffline && offline ? { ...networkContent, manifestUrl: offline.url, format: undefined } : networkContent),
    [isOffline, offline, networkContent],
  );

  /** La stagione aperta nel pannello Episodi, quando non è quella in scena. */
  const [panelSeason, setPanelSeason] = useState<number | null>(null);

  // Una puntata si sceglie scrivendola nelle sorgenti del titolo e buttando via
  // l'indirizzo già trovato, che era di un'altra.
  const playEpisode = useCallback(
    (itemId: string, { season, episode }: EpisodeRef) => {
      patchSource(itemId, { searchSeason: season, searchEpisode: episode });
      setPanelSeason(null);
      forget(itemId);
    },
    [patchSource, forget],
  );

  const upNext = networkContent.nextEpisode;
  const selectContent = useCallback(
    (id: string | null) => {
      clearOffline();
      if (upNext && id === upNext.id) {
        playEpisode(networkContent.id, { season: upNext.seasonNumber, episode: upNext.episodeNumber });
        return;
      }
      setPanelSeason(null);
      setSelectedId(id);
    },
    [clearOffline, upNext, playEpisode, networkContent.id],
  );

  // --- Panels, party, hosts -------------------------------------------------
  const [panel, setPanel] = useState<Panel>(null);

  // Empty relay URL keeps the BroadcastChannel default (same-browser tabs);
  // a ws:// or wss:// address makes the room reach other devices.
  const transport = useMemo(
    () => (prefs.watchPartyRelayUrl.trim() ? new WebSocketTransport(prefs.watchPartyRelayUrl.trim()) : undefined),
    [prefs.watchPartyRelayUrl],
  );
  const watchParty = useWatchParty(userId, prefs.displayName && prefs.displayName !== "Tu" ? prefs.displayName : t("Player.tu"), transport);
  const hostMonitor = useHostMonitor();

  // A marathon in CineMate is a *saga* run with a bookmark (PRODUCT.md §3.4),
  // not "everything you own". The bar used to queue up the whole shelf, which
  // meant two different things called Maratona in the same app; it now covers
  // the saga of whatever is playing, and disappears for a standalone title.
  const currentCollectionId = items.find((i) => i.id === networkContent.id)?.collectionId ?? null;
  const marathonPlaylist = useMemo(() => {
    if (currentCollectionId == null) return [];
    const byId = new Map(items.map((i) => [i.id, i]));
    return playable
      .filter((c) => byId.get(c.id)?.collectionId === currentCollectionId)
      .map((c, i) => ({
        id: c.id,
        order: i,
        title: c.title,
        durationSec: c.durationSec,
        posterUrl: c.posterUrl,
      }));
  }, [playable, items, currentCollectionId]);

  // Keyed by the saga, so the bookmark survives adding a source to another
  // title — and matches the key the rest of the app uses for the same saga.
  const marathon = useMarathonMode(marathonPlaylist, `saga:${currentCollectionId ?? "none"}`);

  // Keep the bar describing what is actually on screen: picking a chapter from
  // the chips is the same intention as advancing the queue.
  const marathonIndex = marathonPlaylist.findIndex((e) => e.id === networkContent.id);
  const jumpTo = marathon.jumpTo;
  useEffect(() => {
    if (marathonIndex >= 0 && marathonIndex !== marathon.index) jumpTo(marathonIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marathonIndex, jumpTo]);

  // Polled rather than read once, so the chip keeps ticking up while a video is
  // playing instead of only when this page happens to re-render.
  const [lifetime, setLifetime] = useState(getLifetimeStats);
  useVisibleInterval(() => setLifetime(getLifetimeStats()), 5000);

  // Opened from an invite link (?party=<id>): join that room straight away
  // rather than making the guest find the code and paste it back in. The param
  // is then dropped so a refresh doesn't try to rejoin.
  const partyParam = searchParams.get("party");
  useEffect(() => {
    if (!partyParam) return;
    watchParty.joinRoom(partyParam);
    setPanel("party");
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partyParam]);

  // Host failover works by rewriting the origin of every segment request to the
  // active host, which is only correct for a title actually served by the
  // mirrored pool. Left unchecked it would redirect *any* source — a box on
  // your LAN, a one-off origin, a blob URL from a download — at whichever host
  // happens to be configured, and nothing would play.
  const pooledOrigins = useMemo(
    () => new Set(hostMonitor.hosts.map((h) => originOf(h.url)).filter((o): o is string => o !== null)),
    [hostMonitor.hosts],
  );
  const servedByPool = !isOffline && pooledOrigins.has(originOf(content.manifestUrl) ?? "");
  const activeHost = servedByPool ? hostMonitor.activeHost : null;

  // Load balancing re-rolls here and only here: starting a new title is the one
  // moment a different mirror costs nothing. It is a no-op in the other two
  // modes, and it deliberately keys on the title rather than on the manifest —
  // a failover that rewrote the address must not count as a new session and
  // send the pool looking for yet another host.
  const rebalance = hostMonitor.rebalance;
  useEffect(() => {
    if (servedByPool) rebalance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content.id, servedByPool]);

  // Reads the playhead for "use the current position" in the source panel.
  // Pulled from the player on demand rather than tracked here, so pausing at
  // the exact frame you want to mark gives that exact second.
  const playerApi = useRef<{ getCurrentTime: () => number } | null>(null);
  const onPlayerReady = useCallback((api: { getCurrentTime: () => number }) => {
    playerApi.current = api;
  }, []);
  const getCurrentTime = useCallback(() => playerApi.current?.getCurrentTime() ?? 0, []);

  const resolveRecommendations = useCallback(
    async (forContent: MediaContent) => recommendFromLibrary(forContent, items, playableIds),
    [items, playableIds],
  );

  // Watching a title to the end here is the same event as ticking it off by
  // hand: it belongs in the diary, and going through setStatus means the
  // history entry, the achievements and the "continua la storia" prompt all
  // fire exactly as they do from the library. Only ever an upgrade to "Visto" —
  // never a downgrade, and never a second entry for something already watched.
  //
  // For a series the event is narrower: one episode ended, not the show. It
  // used to mark the whole series «Visto» at the end of its first episode.
  // Now the episode that was playing goes into the registry, and a chosen one
  // moves on to the following one so the next play continues from there — even
  // when earlier seasons were never ticked off.
  const setStatus = useLibrary((s) => s.setStatus);
  const markEpisodeWatched = useLibrary((s) => s.markEpisodeWatched);
  const markWatchedInLibrary = useCallback(
    (contentId: string) => {
      const item = useLibrary.getState().items.find((i) => i.id === contentId);
      if (!item) return;
      if (isEpisodic(item)) {
        const source = lookup(contentId);
        const played = answers[contentId]?.position ?? chosenPosition(item, source);
        markEpisodeWatched(contentId, played);
        if (source.searchSeason !== undefined || source.searchEpisode !== undefined) {
          const updated = useLibrary.getState().items.find((i) => i.id === contentId);
          const next = updated ? (followingEpisode(updated, played) ?? nextEpisode(updated)) : null;
          patchSource(contentId, next ? { searchSeason: next.season, searchEpisode: next.episode } : { searchSeason: undefined, searchEpisode: undefined });
        }
        return;
      }
      if (item.status !== "Visto") setStatus(contentId, "Visto");
    },
    [setStatus, markEpisodeWatched, lookup, patchSource, answers],
  );

  const hasOwnSources = catalog.length > 0;
  const selectedItem = items.find((i) => i.id === content.id) ?? null;

  // --- Quello che il player mostra della libreria ---------------------------

  const navigate = useNavigate();
  const updateItem = useLibrary((s) => s.updateItem);
  const pushToast = useLibrary((s) => s.pushToast);

  // "S1:E4 «Titolo»" per una serie, il solo titolo per un film. L'etichetta è
  // costruita qui e non nel player perché è la libreria a sapere a che punto
  // della serie sei — il player conosce solo il file che sta riproducendo.
  const label = part ? `${part.replace(" · ", ":")} «${content.title}»` : content.title;

  const react = useCallback(
    (reaction: Reaction) => {
      if (!selectedItem) return;
      const vote = REACTION_VOTE[reaction];
      updateItem(selectedItem.id, { vote });
      pushToast("success", t("Player.voto_salvato_10", { v0: voteWord(vote).toLowerCase(), v1: vote }));
    },
    [selectedItem, updateItem, pushToast],
  );

  /*
   * Le puntate della serie in riproduzione, per la scheda «Questa serie» del
   * pannello Episodi.
   *
   * Arrivano da TMDB come nella scheda del titolo, e per la stessa ragione:
   * mentre guardi la quinta puntata la domanda è «come si chiama la sesta e
   * quanto dura», non «cos'altro ho sullo scaffale».
   */
  const seriesId = selectedItem?.tmdbMediaType === "tv" ? selectedItem.tmdbId : null;
  const seasonList = useMemo(
    () => Array.from({ length: Math.max(1, selectedItem?.seasons || 1) }, (_, i) => i + 1),
    [selectedItem?.seasons],
  );
  const season = panelSeason ?? position?.season ?? 1;
  const currentEpisode = position?.season === season ? position.episode : null;
  const [seasonEpisodes, setSeasonEpisodes] = useState<SeriesEpisode[] | null>(null);

  useEffect(() => {
    setSeasonEpisodes(null);
    if (!seriesId || !tmdbApiKey) return;
    let cancelled = false;
    getSeason(seriesId, season, tmdbApiKey)
      .then((list) => {
        if (cancelled) return;
        setSeasonEpisodes(
          list.map((e) => ({
            number: e.episodeNumber,
            title: e.title,
            overview: e.overview,
            stillUrl: stillUrl(e.stillPath),
            runtime: e.runtime,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setSeasonEpisodes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [seriesId, season, tmdbApiKey]);

  const series = useMemo<SeriesEpisodesProps | null>(() => {
    if (!seriesId || !selectedItem) return null;
    return {
      seasons: seasonList,
      season,
      onSeason: setPanelSeason,
      episodes: seasonEpisodes,
      current: currentEpisode,
      onPlay: (episode) => playEpisode(selectedItem.id, { season, episode: episode.number }),
    };
  }, [seriesId, selectedItem, seasonList, season, seasonEpisodes, currentEpisode, playEpisode]);

  // Cosa altro si può riprodurre, per il pannello "Episodi" dentro la scena.
  const playlist = useMemo<PlaylistEntry[]>(
    () =>
      playable.map((c) => {
        const item = items.find((i) => i.id === c.id);
        return {
          id: c.id,
          title: c.title,
          posterUrl: c.posterUrl,
          subtitle: item ? resumeLabel(item) : undefined,
        };
      }),
    [playable, items],
  );

  const shareMoment = useCallback(
    async (startSec: number, lengthSec: number) => {
      if (!selectedItem) return "failed" as const;
      return shareOrCopy({
        title: selectedItem.title,
        text: t("Player.un_momento_di", { v0: selectedItem.title }),
        url: momentShareUrl(selectedItem.id, startSec, lengthSec),
      });
    },
    [selectedItem],
  );

  // --- Quando il video parte altrove, o non c'è ------------------------------

  const longWait = useLongWait(waiting);
  const waitingText = waiting
    ? [
        t("Player.cerco_su_xtream", { v0: part ? `${content.title} ${part}` : content.title }),
        ...(longWait ? [t("Player.la_prima_volta_scarico")] : []),
      ].join("\n")
    : null;

  const openOutside = useXtream((s) => s.openOutside);
  /** Quello che si è deciso per questo video soltanto, contro l'impostazione. */
  const [place, setPlace] = useState<{ url: string; outside: boolean } | null>(null);
  const xtreamUrl = !isOffline && answer?.source?.via === "xtream" ? answer.source.url : null;
  const playsHere = account !== null && canPlayHere(account);
  const elsewhere =
    (xtreamUrl !== null || (waiting && !isOffline)) &&
    (!playsHere || (place && place.url === xtreamUrl ? place.outside : openOutside));
  const openElsewhere = xtreamUrl && !elsewhere ? () => setPlace({ url: xtreamUrl, outside: true }) : undefined;
  /** Nessun indirizzo da nessuna parte: al posto del video c'è come trovarlo. */
  const missing = !resolving && !content.manifestUrl;
  /** C'è una libreria da cui scegliere, ma nessuno ha scelto. */
  const unchosen = hasOwnSources && !selectedItem;

  // Il pannello Xtream sta già al posto del video, quando il video non c'è.
  const tabs = TABS.filter((tab) => tab.id !== "xtream" || (account !== null && !missing));
  const downloadable = useMemo(() => playable.filter((c) => c.manifestUrl), [playable]);

  function searchAgain(fresh: boolean) {
    if (!targetItem) return;
    if (fresh) setRefreshing(targetItem.id);
    forget(targetItem.id);
  }

  // Un'altra app non racconta com'è andata: che sia finita lo dice chi guarda.
  function finishElsewhere() {
    markWatchedInLibrary(content.id);
    if (part) pushToast("success", t("Player.segnata_come_vista", { v0: part }));
    if (upNext) selectContent(upNext.id);
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-[var(--gutter)] py-6 sm:py-10">
      <header className="flex flex-col gap-1.5">
        <h1 className="t-display text-text">{t("Player.player")}</h1>
        <p className="text-sm text-text-muted">
          {t("Player.riproduce_le_sorgenti_hls")}
        </p>
      </header>

      {!hasOwnSources && (
        <EmptyState
          title={t("Player.nessuna_sorgente_sul_tuo")}
          description={t("Player.scrivi_una_volta_sola")}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openSettings("sorgenti")} className="btn btn-secondary">
                {t("Player.scrivi_l_indirizzo")}
              </button>
              {!account && (
                <button type="button" onClick={() => openSettings("xtream")} className="btn btn-secondary">
                  {t("Player.collega_xtream")}
                </button>
              )}
            </div>
          }
        />
      )}
      {unchosen && (
        <EmptyState
          title={t("Player.scegli_cosa_guardare")}
          description={t("Player.apri_un_titolo")}
          action={
            <button type="button" onClick={() => navigate("/libreria")} className="btn btn-primary">
              {t("Player.vai_alla_libreria")}
            </button>
          }
        />
      )}

      {/* What the player is doing about the address, so a title that won't
          start says why instead of sitting on a black rectangle. */}
      {resolving && !waiting && (
        <p role="status" className="text-sm text-text-muted">
          {t("Player.cerco")}{baseContent.title}{t("Player.sui_tuoi_indirizzi")}
          {linkHosts.some((h) => h.enabled) ? t("Player.e_sui_siti_che") : ""}…
        </p>
      )}
      {resolvedUrl === null && (addresses.length > 0 || linkHosts.some((h) => h.enabled)) && (
        <div role="alert" className="rounded-md bg-surface px-4 py-3 text-sm text-text-muted shadow-[var(--shadow-sm)]">
          {/* Il rosso sta sul titoletto e sull'icona: il paragrafo che spiega
              cosa fare si legge nel tono del testo, non come un allarme. */}
          <p className="mb-1 flex items-center gap-2 font-medium" style={{ color: "var(--danger)" }}>
            <ErrorIcon size={16} />
            {t("Player.non_trovato")}
          </p>
          <p>
            «{baseContent.title}{t("Player.non_si_trova_su")}
          </p>
          {/* Come è andata la ricerca sui siti, quando ce n'era uno da
              interrogare: senza questa riga «non trovato» copre due situazioni
              molto diverse — il titolo non c'era, oppure il browser non ci ha
              lasciato leggere la risposta — e solo la seconda si risolve
              aprendo il Web Viewer. */}
          {siteOutcome && siteOutcome.kind !== "niente-host" && (
            <p className="mt-3 pt-3 shadow-[inset_0_1px_0_var(--separator)]">
              {outcomeMessage(siteOutcome)}
              {(siteOutcome.kind === "solo-pagina" ||
                siteOutcome.kind === "bloccato" ||
                siteOutcome.kind === "nessun-risultato") && (
                <button
                  type="button"
                  onClick={() =>
                    openViewer(
                      siteOutcome.kind === "solo-pagina" ? siteOutcome.pageUrl : siteOutcome.searchUrl,
                      targetItem ? { itemId: targetItem.id, title: targetItem.title } : undefined,
                    )
                  }
                  className="ml-1.5 font-medium text-accent-text underline-offset-2 hover:underline"
                >
                  {t("Player.apri_nel_web_viewer")}
                </button>
              )}
            </p>
          )}
        </div>
      )}

      {/* La scelta del titolo stava qui, in una fila di pastiglie: fuori dalla
          scena, invisibile a schermo intero e illeggibile oltre la mezza
          dozzina di titoli. Ora è il pannello "Episodi" dentro il player. */}

      {elsewhere && (
        <ExternalStage
          url={xtreamUrl ?? ""}
          tabUrl={xtreamUrl && account && !pageCanUse(account.server) ? xtreamUrl : undefined}
          title={label}
          text={waitingText ?? (playsHere ? t("Player.aprilo_nell_app") : t("Player.questo_server_non_ha"))}
        >
          {xtreamUrl && (
            <>
              {playsHere && (
                <button
                  type="button"
                  onClick={() => setPlace({ url: xtreamUrl, outside: false })}
                  className="btn btn-plain btn-sm"
                >
                  {t("Player.riproduci_qui")}
                </button>
              )}
              {(part || selectedItem?.status !== "Visto") && (
                <button type="button" onClick={finishElsewhere} className="btn btn-plain btn-sm">
                  {upNext
                    ? t("Player.finita_passa_a", { v0: `S${upNext.seasonNumber} · E${upNext.episodeNumber}` })
                    : t("Player.segna_come_visto")}
                </button>
              )}
            </>
          )}
        </ExternalStage>
      )}

      <div className="pv-app">
        {missing && targetItem && account && (
          <XtreamPanel
            item={targetItem}
            account={account}
            outcome={answer?.xtream}
            busy={resolving}
            position={position}
            onSearch={searchAgain}
          />
        )}
        {!elsewhere && !missing && !unchosen && (
        <VideoPlayer
          content={content}
          onSelectContent={selectContent}
          dataSaverMode={prefs.dataSaver}
          watchParty={panel === "party" ? watchParty : undefined}
          activeHostOrigin={activeHost?.url ?? null}
          activeHostName={activeHost?.name ?? null}
          isPrimaryHostActive={!activeHost || activeHost.role === "primary"}
          resolveRecommendations={resolveRecommendations}
          onPlayerReady={onPlayerReady}
          sourceLabel={isOffline ? t("Player.dai_download") : xtreamUrl ? "Xtream" : null}
          waitingText={waitingText}
          onOpenElsewhere={openElsewhere}
          onCompleted={markWatchedInLibrary}
          label={label}
          reaction={reactionOf(selectedItem?.vote)}
          onReact={selectedItem ? react : undefined}
          onClose={() => navigate(-1)}
          playlist={playlist}
          series={series}
          onShareMoment={selectedItem ? shareMoment : undefined}
          startAtSec={startAtSec}
        />
        )}

        <MarathonBar marathon={marathon} onJumpTo={(i) => selectContent(marathonPlaylist[i]?.id ?? null)} />

        {/*
         * Gli attrezzi compaiono solo quando c'è un titolo tuo aperto.
         *
         * Sorgenti, Siti, Download, Watch Party e Host sono cose che si fanno
         * *a un titolo che stai guardando*: sullo stream di test, o su una
         * pagina aperta senza aver scelto niente, erano cinque schede che non
         * avevano un soggetto — l'attrezzatura del meccanico esposta in
         * salotto. È il motivo per cui ogni lettore, dal cinema in poi, mostra
         * i comandi sul contenuto e non accanto.
         */}
        {selectedItem && (
        <>
        <div className="pv-app-toolbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={panel === t.id}
              className={panel === t.id ? "active" : ""}
              onClick={() => setPanel(panel === t.id ? null : t.id)}
            >
              {t.label}
            </button>
          ))}
          <span className="pv-stat-chip">
            {t("Player.ore_totali")} {(lifetime.totalWatchedSec / 3600).toFixed(1)}h
          </span>
        </div>

        {panel === "sources" && (
          selectedItem ? (
            <SourcePanel
              itemId={selectedItem.id}
              title={selectedItem.title}
              // Resolved with an empty lookup on purpose: the panel wants the
              // link the title carries, not the override it may already have.
              linkManifest={streamUrlOf(selectedItem, () => EMPTY_SOURCE)}
              getCurrentTime={getCurrentTime}
            />
          ) : (
            <div className="pv-panel">
              <p className="pv-empty">
                {t("Player.lo_stream_di_test")}
              </p>
            </div>
          )
        )}
        {panel === "sites" && (
          <LinkHostPanel item={targetItem} outcome={siteOutcome} busy={resolving} />
        )}
        {panel === "xtream" && account && !missing && (
          <XtreamPanel
            item={selectedItem}
            account={account}
            outcome={answer?.xtream}
            busy={resolving}
            position={position}
            onSearch={searchAgain}
            onOpenElsewhere={openElsewhere}
          />
        )}
        {panel === "downloads" && (
          <DownloadManagerUI
            library={downloadable}
            onPlayOffline={playOffline}
            offlineContentId={offline?.contentId ?? null}
          />
        )}
        {panel === "party" && (
          <>
            <WatchPartyPanel watchParty={watchParty} />
            <div className="pv-panel">
              <div className="pv-panel-header">
                <h3>{t("Player.impostazioni")}</h3>
              </div>
              <label className="pv-field">
                <span>{t("Player.il_tuo_nome_nella")}</span>
                <input
                  value={prefs.displayName}
                  onChange={(e) => prefs.set({ displayName: e.target.value })}
                  placeholder={t("Player.tu")}
                />
              </label>
              <label className="pv-field">
                <span>{t("Player.relay_per_guardare_assieme")}</span>
                <input
                  value={prefs.watchPartyRelayUrl}
                  onChange={(e) => prefs.set({ watchPartyRelayUrl: e.target.value })}
                  placeholder="wss://…"
                />
              </label>
              <p className="pv-empty">
                {prefs.watchPartyRelayUrl.trim()
                  ? t("Player.la_stanza_passa_dal")
                  : t("Player.senza_relay_la_stanza")}
              </p>
              <label className="pv-toggle">
                <input
                  type="checkbox"
                  checked={prefs.dataSaver}
                  onChange={(e) => prefs.set({ dataSaver: e.target.checked })}
                />
                {t("Player.risparmio_dati_limita_la")}
              </label>
            </div>
          </>
        )}
        {panel === "hosts" && <HostManagerPanel hostMonitor={hostMonitor} />}
        </>
        )}
      </div>
    </div>
  );
}
