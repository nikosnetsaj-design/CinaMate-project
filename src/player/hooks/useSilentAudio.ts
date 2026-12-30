import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** Quanti byte sono stati decodificati. Non è uno standard: non tutti i browser lo dicono. */
type DecodingVideo = HTMLVideoElement & { webkitAudioDecodedByteCount?: number; webkitVideoDecodedByteCount?: number };

/** Quanto film deve scorrere prima di credere al silenzio. */
const LISTEN_SEC = 3;

/**
 * Un film che va, ma muto.
 *
 * Molti file portano l'audio in AC-3 o in DTS, che quasi nessun browser legge. Il
 * browser non lo considera un errore: butta via la traccia e mostra le immagini, e
 * chi guarda cerca il guasto nel volume. Se dopo qualche secondo di film non è
 * stato decodificato nemmeno un byte di audio, lo si dice. Vale anche a volume
 * zero: un audio spento si decodifica lo stesso.
 */
export function useSilentAudio(
  videoRef: RefObject<HTMLVideoElement | null>,
  /** Cambia a ogni sorgente nuova: il silenzio di una non dice niente dell'altra. */
  source: string,
  enabled: boolean,
): [silent: boolean, dismiss: () => void] {
  const [silent, setSilent] = useState(false);

  useEffect(() => {
    const video: DecodingVideo | null = videoRef.current;
    if (!enabled || !video) return;
    const stop = () => video.removeEventListener('timeupdate', listen);
    function listen() {
      if (!video) return;
      if (video.webkitAudioDecodedByteCount !== 0) {
        stop();
        return;
      }
      if (playedSeconds(video) < LISTEN_SEC) return;
      // Se è a zero anche il video, che si vede, è il browser che non conta.
      if (video.webkitVideoDecodedByteCount) setSilent(true);
      stop();
    }
    video.addEventListener('timeupdate', listen);
    return () => {
      stop();
      setSilent(false);
    };
  }, [videoRef, source, enabled]);

  return [silent, useCallback(() => setSilent(false), [])];
}

/** I secondi scorsi davvero: un salto in avanti non conta. */
function playedSeconds(video: HTMLVideoElement): number {
  let total = 0;
  for (let i = 0; i < video.played.length; i++) total += video.played.end(i) - video.played.start(i);
  return total;
}
