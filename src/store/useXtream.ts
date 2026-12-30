import { create } from "zustand";
import { isRecord, readJson, removeKey, writeJson } from "../lib/localStore";
import type { XtreamAccount, XtreamProfile } from "../lib/xtream";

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

function isAccount(value: unknown): value is XtreamAccount {
  return (
    isRecord(value) &&
    [value.id, value.server, value.username, value.password].every((v) => typeof v === "string" && v !== "") &&
    typeof value.viaReader === "boolean"
  );
}

function isPick(value: unknown): value is XtreamPick {
  return (
    isRecord(value) &&
    (value.kind === "film" || value.kind === "serie") &&
    [value.id, value.name, value.group, value.ext].every((v) => typeof v === "string")
  );
}

function isStored(value: unknown): value is Stored {
  return isRecord(value) && isAccount(value.account);
}

/** Ogni campo si controlla da solo: uno rovinato non deve scollegare l'account. */
function load(): Stored {
  const saved: Partial<Stored> = readJson<Stored>(KEY, isStored, EMPTY);
  return {
    account: saved.account ?? null,
    profile: isRecord(saved.profile) && Array.isArray(saved.profile.formats) ? saved.profile : null,
    searchOnPlay: saved.searchOnPlay !== false,
    openOutside: saved.openOutside === true,
    favourites: Array.isArray(saved.favourites) ? saved.favourites.filter((f) => typeof f === "string") : [],
    picks: isRecord(saved.picks) ? Object.fromEntries(Object.entries(saved.picks).filter(([, p]) => isPick(p))) : {},
  };
}

interface XtreamState extends Stored {
  connect: (account: XtreamAccount, profile: XtreamProfile) => void;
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
      const previous = get().account;
      const same = previous?.server === account.server && previous.username === account.username;
      // Preferiti e scelte sono numeri di *quel* server: su un altro
      // indicherebbero canali e film diversi.
      save({ account, profile, ...(same ? {} : { favourites: [], picks: {} }) });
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

/** Se «Riproduci» può contare su Xtream. */
export function searchesXtream(state: Pick<Stored, "account" | "searchOnPlay">): boolean {
  return state.account !== null && state.searchOnPlay;
}
