import Hls from 'hls.js';
import type { ErrorData } from 'hls.js';
import { t } from "../../lib/i18n";

export interface PlayerFailure {
  /** One line saying what went wrong. */
  message: string;
  /** What to actually do about it — empty when there is nothing useful to say. */
  hint: string;
  /**
   * Whether waiting could fix this by itself. A dead connection recovers; a
   * manifest served without CORS headers never will, and telling someone to
   * "riprova" in that case only wastes their evening.
   */
  transient: boolean;
  /** Aspettare non basta, ma riprovare può servire: «Riprova» resta a chi guarda. */
  retry?: boolean;
}

/**
 * Turns an hls.js fatal error into something worth reading.
 *
 * The generic "impossibile riprodurre il contenuto" is exactly wrong for this
 * app: CineMate plays sources *you* configured, so the failure is almost always
 * a fixable mistake in that configuration — a typo in the address, a server
 * that answers without CORS headers, a file that isn't where the pattern said.
 * Each of those has a different fix, and the player is the only place that
 * knows which one happened.
 */
export function describeFailure(data: ErrorData, live = false): PlayerFailure {
  const status = (data.response as { code?: number } | undefined)?.code ?? 0;
  const url = data.url ?? '';

  const aboutChannel = live ? describeChannelFailure(data, status) : null;
  if (aboutChannel) return aboutChannel;

  // A playlist that isn't a playlist, or one whose codecs this browser cannot
  // open, is settled the moment it is read. This has to come before the network
  // branch: hls.js files an unreadable playlist under NETWORK_ERROR with a 200,
  // so it used to be called a network failure and retried five times over thirty
  // seconds before saying anything — the exact black rectangle this file exists
  // to prevent.
  if (data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR) {
    return {
      message: t("player_playerErrors.l_indirizzo_risponde_ma"),
      hint: t("player_playerErrors.quello_che_arriva_non"),
      transient: false,
    };
  }
  if (data.details === Hls.ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR) {
    return {
      message: t("player_playerErrors.la_playlist_dichiara_codec"),
      hint: t("player_playerErrors.di_solito_e_hevc"),
      transient: false,
    };
  }
  if (data.details === Hls.ErrorDetails.LEVEL_EMPTY_ERROR) {
    return {
      message: t("player_playerErrors.la_playlist_non_contiene"),
      hint: t("player_playerErrors.il_manifest_e_valido"),
      transient: true,
    };
  }

  if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
    if (status === 404 || status === 410) {
      return {
        message: t("player_playerErrors.il_server_risponde_ma"),
        hint: t("player_playerErrors.l_indirizzo_arriva_fin"),
        transient: false,
      };
    }
    if (status === 401 || status === 403) {
      return {
        message: t("player_playerErrors.il_server_rifiuta_la"),
        hint: t("player_playerErrors.serve_un_autenticazione_che"),
        transient: false,
      };
    }
    if (status >= 500) {
      return {
        message: t("player_playerErrors.il_server_ha_un", { v0: status }),
        hint: t("player_playerErrors.non_dipende_da_te"),
        transient: true,
      };
    }
    if (!navigator.onLine) {
      return {
        message: t("player_playerErrors.sei_offline"),
        hint: t("player_playerErrors.riparte_da_solo_appena"),
        transient: true,
      };
    }
    // Status 0 with no response is the signature of a request that never
    // completed: DNS, TLS, or — by far the most common here — a server that
    // simply doesn't send Access-Control-Allow-Origin.
    if (status === 0) {
      return {
        message: t("player_playerErrors.il_server_non_risponde"),
        hint: t("player_playerErrors.di_solito_e_cors"),
        transient: true,
      };
    }
    return {
      message: t("player_playerErrors.errore_di_rete_durante"),
      hint: url ? t("player_playerErrors.ultima_richiesta_fallita", { v0: short(url) }) : '',
      transient: true,
    };
  }

  if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
    if (data.details === Hls.ErrorDetails.BUFFER_INCOMPATIBLE_CODECS_ERROR) {
      return {
        message: t("player_playerErrors.questo_browser_non_sa"),
        hint: t("player_playerErrors.il_flusso_usa_un"),
        transient: false,
      };
    }
    return {
      message: t("player_playerErrors.flusso_danneggiato_durante_la"),
      hint: t("player_playerErrors.il_player_prova_a"),
      transient: true,
    };
  }

  if (data.type === Hls.ErrorTypes.MUX_ERROR) {
    return {
      message: t("player_playerErrors.i_segmenti_non_sono"),
      hint: t("player_playerErrors.la_playlist_punta_a"),
      transient: false,
    };
  }

  return {
    message: t("player_playerErrors.riproduzione_interrotta_da_un"),
    hint: data.details ? t("player_playerErrors.dettaglio_tecnico", { v0: data.details }) : '',
    transient: true,
  };
}

/**
 * Un canale che non parte. Le stesse risposte vogliono dire altro che per un file
 * tuo: non c'è un indirizzo da correggere, c'è un canale spento, o un abbonamento
 * già in uso. Per quest'ultimo i server usano numeri a caso fra i 400, o numeri
 * che non esistono, non solo il 403.
 */
function describeChannelFailure(data: ErrorData, status: number): PlayerFailure | null {
  if (data.type !== Hls.ErrorTypes.NETWORK_ERROR) return null;
  const silent = data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR || data.details === Hls.ErrorDetails.LEVEL_EMPTY_ERROR;
  if (silent || status === 404 || status === 410) {
    return {
      message: t("player_playerErrors.questo_canale_non_trasmette"),
      hint: t("player_playerErrors.il_server_risponde_senza_video"),
      transient: false,
      retry: true,
    };
  }
  if ((status >= 400 && status < 500) || status > 599) {
    return {
      message: t("player_playerErrors.il_server_rifiuta_il_canale"),
      hint: t("player_playerErrors.o_non_e_compreso"),
      transient: false,
      retry: true,
    };
  }
  return null;
}

/**
 * Vero quando la richiesta non ha avuto una risposta leggibile: nessun server, o
 * un server che non dà ai siti il permesso (CORS). Il browser non dice quale dei
 * due — lo si chiede con `serverAnswers`.
 */
export function isSilence(data: ErrorData): boolean {
  const status = (data.response as { code?: number } | undefined)?.code ?? 0;
  return data.type === Hls.ErrorTypes.NETWORK_ERROR && status === 0 && navigator.onLine;
}

/** Quanto aspettare che il server dia un segno di vita. */
const ANSWER_MS = 6000;

/**
 * Se a quell'indirizzo c'è qualcuno, anche quando la risposta non si può leggere.
 *
 * Una richiesta `no-cors` riesce appena il server risponde qualunque cosa, e
 * fallisce solo se non risponde nessuno. Non dice *che cosa* ha risposto, ma è la
 * sola differenza che serve qui: aspettare ha senso oppure no.
 */
export async function serverAnswers(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_MS);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    // Il corpo non serve: potrebbe essere un film intero.
    controller.abort();
  }
}

/** Il server c'è, ma non lascia leggere i suoi video ai siti. Aspettare è inutile. */
export function describeUnreadable(): PlayerFailure {
  return {
    message: t("player_playerErrors.il_server_non_da_il_permesso"),
    hint: t("player_playerErrors.manca_l_intestazione_cors"),
    transient: false,
  };
}

/** Un canale che ha smesso di trasmettere. */
export function describeLiveEnd(): PlayerFailure {
  return {
    message: t("player_playerErrors.la_diretta_si_e_interrotta"),
    hint: t("player_playerErrors.il_canale_ha_smesso"),
    transient: true,
  };
}

/**
 * L'errore del `<video>` quando l'indirizzo l'ha in mano lui: un file, o una
 * playlist letta dal browser. Racconta molto meno di hls.js — quattro numeri in
 * tutto — e il quarto vuol dire insieme «non c'è» e «non lo so leggere»: si dicono
 * tutt'e due, invece di sceglierne una a caso.
 */
export function describeMediaError(error: Pick<MediaError, 'code'>, url: string, isFile: boolean): PlayerFailure {
  if (!navigator.onLine) {
    return {
      message: t("player_playerErrors.sei_offline"),
      hint: t("player_playerErrors.riparte_da_solo_appena"),
      transient: true,
    };
  }
  const MEDIA_ERR_NETWORK = 2;
  const MEDIA_ERR_DECODE = 3;
  if (error.code === MEDIA_ERR_NETWORK) {
    return {
      message: t("player_playerErrors.la_connessione_si_e_interrotta"),
      hint: t("player_playerErrors.se_l_abbonamento_concede"),
      transient: true,
    };
  }
  if (error.code === MEDIA_ERR_DECODE) {
    return {
      message: t("player_playerErrors.qui_il_video_e_rovinato"),
      hint: t("player_playerErrors.prova_un_altra_versione"),
      transient: false,
      retry: true,
    };
  }
  const extension = isFile ? /\.([a-z0-9]{2,4})(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() : undefined;
  return {
    message: extension
      ? t("player_playerErrors.il_file_non_si_apre_qui", { v0: `.${extension}` })
      : t("player_playerErrors.questo_flusso_non_si_apre"),
    hint: t("player_playerErrors.o_il_formato_o_il_server"),
    transient: false,
    retry: true,
  };
}

/** Keeps a URL readable in a message box instead of wrapping over four lines. */
function short(url: string): string {
  try {
    const u = new URL(url);
    const tail = u.pathname.split('/').filter(Boolean).pop() ?? '';
    return `${u.host}/…/${tail}`;
  } catch {
    return url.length > 60 ? `${url.slice(0, 57)}…` : url;
  }
}
