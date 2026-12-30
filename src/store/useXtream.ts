import { create } from "zustand";
import { isRecord, readJson, removeKey, writeJson } from "../lib/localStore";
import type { XtreamAccount, XtreamProfile, XtreamVia } from "../lib/xtream";

const KEY = "cinemate:xtream:v1";

/**
 * L'account Xtream e le scelte che gli stanno attorno.
 *
 * Utente e password restano qui, su questo dispositivo, come le chiavi API: non
 * finiscono nel backup, nel registro degli errori, nelle condivisioni o nei
 * download. Per lo stesso motivo le versioni scelte a mano si ricordano con il
 * loro numero e mai con l'indirizzo, che le credenziali le contiene.
 *
 * Questo store lo legge anche «Guarda», quindi sta nel primo caricamento: del
 * client importa solo i tipi, e il codice che parla con il server arriva dopo.
 */

/** Una voce dell'elenco del server, legata a mano a un titolo della libreria. */
export interface XtreamPick {
  kind: "film" | "serie";
  id: string;
  name: string;
  group: string;
  ext: string;
}

interface Stored {
  account: XtreamAccount | null;
  /** Quello che il server dice dell'abbonamento. Un file non lo dice. */
  profile: XtreamProfile | null;
  /** «Riproduci» cerca anche qui. */
  searchOnPlay: boolean;
  /** Il video parte in un'altra app invece che nel lettore. */
  openOutside: boolean;
  favourites: string[];
  picks: Record<string, XtreamPick>;
}

const EMPTY: Stored = {
  account: null,
  profile: null,
  searchOnPlay: true,
  openOutside: false,
  favourites: [],
  picks: {},
};

const VIAS: XtreamVia[] = ["diretto", "lettore", "ponte", "file"];

function readAccount(value: unknown): XtreamAccount | null {
  if (!isRecord(value)) return null;
  const { id, server, username, password } = value;
  const filled = (v: unknown): v is string => typeof v === "string" && v !== "";
  if (!filled(id) || !filled(server) || !filled(username) || !filled(password)) return null;
  // Prima del ponte e del file c'erano due strade sole, scritte come un sì o un no.
  const via = VIAS.find((v) => v === value.via) ?? (value.viaReader === true ? "lettore" : "diretto");
  return { id, server, username, password, via };
}

function isPick(value: unknown): value is XtreamPick {
  return (
    isRecord(value) &&
    (value.kind === "film" || value.kind === "serie") &&
    [value.id, value.name, value.group, value.ext].every((v) => typeof v === "string")
  );
}

/** Ogni campo si controlla da solo: uno rovinato non deve scollegare l'account. */
function load(): Stored {
  const saved = readJson<Partial<Stored>>(KEY, isRecord, {});
  const account = readAccount(saved.account);
  if (!account) return EMPTY;
  return {
    account,
    profile: isRecord(saved.profile) && Array.isArray(saved.profile.formats) ? saved.profile : null,
    searchOnPlay: saved.searchOnPlay !== false,
    openOutside: saved.openOutside === true,
    favourites: Array.isArray(saved.favourites) ? saved.favourites.filter((f) => typeof f === "string") : [],
    picks: isRecord(saved.picks) ? Object.fromEntries(Object.entries(saved.picks).filter(([, p]) => isPick(p))) : {},
  };
}

interface XtreamState extends Stored {
  connect: (account: XtreamAccount, profile: XtreamProfile | null) => void;
  /** Cancella credenziali, preferiti e scelte. Gli elenchi li toglie `forgetCatalog`. */
  disconnect: () => void;
  setProfile: (profile: XtreamProfile) => void;
  setOptions: (patch: Partial<Pick<Stored, "searchOnPlay" | "openOutside">>) => void;
  toggleFavourite: (channelId: string) => void;
  /** Lega un titolo a una voce precisa, o torna alla ricerca automatica con `null`. */
  setPick: (itemId: string, pick: XtreamPick | null) => void;
}

export const useXtream = create<XtreamState>((set, get) => {
  function save(patch: Partial<Stored>) {
    const { account, profile, searchOnPlay, openOutside, favourites, picks } = { ...get(), ...patch };
    writeJson(KEY, { account, profile, searchOnPlay, openOutside, favourites, picks });
    set(patch);
  }

  return {
    ...load(),

    connect: (account, profile) => {
      const { account: previous, favourites, picks } = get();
      // Preferiti e scelte sono numeri di *quel* server: su un altro
      // indicherebbero canali e film diversi.
      if (!previous || hostOf(previous.server) !== hostOf(account.server) || previous.username !== account.username) {
        save({ account, profile, favourites: [], picks: {} });
        return;
      }
      // In un file le serie non hanno un numero loro, e prendono il nome.
      const renamed = (previous.via === "file") !== (account.via === "file");
      const kept = Object.entries(picks).filter(([, pick]) => !renamed || pick.kind === "film");
      save({ account, profile, favourites, picks: Object.fromEntries(kept) });
    },

    disconnect: () => {
      removeKey(KEY);
      set({ ...EMPTY });
    },

    setProfile: (profile) => {
      // La risposta può arrivare quando l'account è già stato scollegato.
      if (get().account) save({ profile });
    },
    setOptions: (patch) => save(patch),

    toggleFavourite: (channelId) => {
      const { favourites } = get();
      save({
        favourites: favourites.includes(channelId) ? favourites.filter((f) => f !== channelId) : [...favourites, channelId],
      });
    },

    setPick: (itemId, pick) => {
      const picks = { ...get().picks };
      if (pick) picks[itemId] = pick;
      else delete picks[itemId];
      save({ picks });
    },
  };
});

/** Senza protocollo e porta: passando dal ponte possono cambiare, e il server è lo stesso. */
function hostOf(server: string): string {
  try {
    return new URL(server).hostname;
  } catch {
    return server;
  }
}

/** Se «Riproduci» può contare su Xtream. */
export function searchesXtream(state: Pick<Stored, "account" | "searchOnPlay">): boolean {
  return state.account !== null && state.searchOnPlay;
}
