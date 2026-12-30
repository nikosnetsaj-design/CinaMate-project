import type { Item } from "../types";
import type { XtreamPick } from "../store/useXtream";
import type { StreamFormat } from "./types";
import { followingEpisode, isSeriesTitle, seasonLayout, type EpisodeRef } from "../lib/episodes";
import { lang } from "../lib/i18n";
import { STALE_AFTER_MS, loadMovies, loadSeries, loadSeriesDetails, savedTitles, type Snapshot } from "../lib/xtreamCatalog";
import { certaintyOf, findEpisode, findInList, titleKey, type Listed, type Match, type Wanted } from "../lib/xtreamMatch";
import {
  XtreamError,
  episodeUrl,
  fetchMovieFacts,
  movieUrl,
  type XtreamAccount,
  type XtreamEpisode,
  type XtreamFacts,
  type XtreamFailure,
} from "../lib/xtream";

/**
 * «Riproduci» su un titolo della libreria, quando c'è un account Xtream: si
 * cerca nel suo elenco e si torna con l'indirizzo del video.
 *
 * Non è una ricerca in rete e non scopre niente: l'elenco è quello del server
 * che hai scritto tu, scaricato con le tue credenziali. Il server o ha quel
 * titolo o non ce l'ha, e la risposta lo dice.
 */

export type XtreamOutcome =
  | {
      kind: "trovato";
      url: string;
      format: StreamFormat;
      entry: XtreamPick;
      /** Le altre versioni dello stesso titolo: lingua, qualità, formato. */
      others: XtreamPick[];
      /** Falso quando il server non dà né anno né codice per esserne sicuri. */
      certain: boolean;
      /** La puntata dopo questa, se il server ce l'ha: è quella che parte da sola. */
      next: EpisodeRef | null;
    }
  /** Niente di identico, ma qualcosa di simile: sceglie chi guarda. */
  | { kind: "forse"; entries: XtreamPick[] }
  | { kind: "episodio-mancante"; entry: XtreamPick; others: XtreamPick[] }
  | { kind: "non-trovato" }
  | { kind: "errore"; failure: XtreamFailure };

export interface XtreamSearch {
  account: XtreamAccount;
  /** La versione scelta a mano per questo titolo, se ce n'è una. */
  pick?: XtreamPick;
  /** Il titolo originale, chiesto solo se quello della libreria non basta. */
  originalTitle?: () => Promise<string | null>;
  /** Riscarica gli elenchi invece di usare la copia salvata. */
  fresh?: boolean;
  /** Con il controllo genitori acceso, le voci per adulti non si propongono. */
  hideAdult?: boolean;
}

/** Quante schede si chiedono al server per sciogliere un dubbio. */
const MAX_CHECKS = 4;
/** Oltre, l'elenco delle versioni smette di aiutare a scegliere. */
const MAX_OTHERS = 12;

export async function findOnXtream(
  item: Item,
  search: XtreamSearch,
  position: EpisodeRef,
  signal?: AbortSignal,
): Promise<XtreamOutcome> {
  try {
    return isSeriesTitle(item) ? await findSeries(item, search, position) : await findMovie(item, search, signal);
  } catch (error) {
    return { kind: "errore", failure: error instanceof XtreamError ? error.failure : "non-raggiungibile" };
  }
}

async function findMovie(item: Item, search: XtreamSearch, signal?: AbortSignal): Promise<XtreamOutcome> {
  const { account, pick } = search;
  if (pick?.kind === "film") return movieFound(account, pick, await otherVersions(item, search, pick), true);

  const { wanted, result } = await lookUp(item, search, (maxAge) => loadMovies(account, maxAge), false);
  let same: Match<Listed>[] = result.same;
  let similar: Listed[] = result.similar;
  if (same.length && same[0].certainty === "titolo") {
    const checked = await Promise.all(
      same.slice(0, MAX_CHECKS).map(async (match) => ({
        match,
        facts: await fetchMovieFacts(account, match.entry.id, signal).catch(() => null),
      })),
    );
    const settled = settle(wanted, checked);
    same = settled.same;
    similar = [...settled.different, ...similar];
  }
  if (!same.length || isAmbiguous(same)) return maybe([...same.map((m) => m.entry), ...similar], "film");
  const [best, ...others] = same.slice(0, MAX_OTHERS + 1).map((m) => toPick(m.entry, "film"));
  return movieFound(account, best, others, same[0].certainty !== "titolo");
}

function movieFound(account: XtreamAccount, entry: XtreamPick, others: XtreamPick[], certain: boolean): XtreamOutcome {
  return { kind: "trovato", url: movieUrl(account, entry.id, entry.ext), format: formatOf(entry.ext), entry, others, certain, next: null };
}

/**
 * Le altre versioni di un titolo scelto a mano. Solo dall'elenco già salvato: la
 * scelta basta a partire, e scaricarne uno intero per offrire alternative
 * farebbe aspettare chi ha già deciso.
 */
async function otherVersions(item: Item, search: XtreamSearch, pick: XtreamPick): Promise<XtreamPick[]> {
  const list = await savedTitles(search.account, pick.kind);
  return findInList(wantedFrom(item), allowed(list, search), lang, pick.kind === "serie")
    .same.filter((m) => m.entry.id !== pick.id)
    .slice(0, MAX_OTHERS)
    .map((m) => toPick(m.entry, pick.kind));
}

async function findSeries(item: Item, search: XtreamSearch, position: EpisodeRef): Promise<XtreamOutcome> {
  const { account, pick, fresh } = search;
  let matches: Match<Listed>[] = [];
  let wanted: Wanted | null = null;
  let similar: Listed[] = [];
  if (pick?.kind !== "serie") {
    const found = await lookUp(item, search, (maxAge) => loadSeries(account, maxAge), true);
    wanted = found.wanted;
    matches = found.result.same;
    similar = found.result.similar;
    if (matches.length && !wanted.year && isAmbiguous(matches)) return maybe([...matches.map((m) => m.entry), ...similar], "serie");
  }

  const candidates = pick?.kind === "serie" ? [pick] : matches.slice(0, MAX_CHECKS).map((m) => toPick(m.entry, "serie"));
  const versions = pick?.kind === "serie" ? await otherVersions(item, search, pick) : [];
  const kept: XtreamPick[] = [];
  let failure: unknown = null;
  for (const [i, candidate] of candidates.entries()) {
    let details;
    try {
      details = await loadSeriesDetails(account, candidate.id, fresh);
    } catch (error) {
      failure = error;
      continue;
    }
    const match = matches.at(i);
    let certain = !match || match.certainty !== "titolo";
    if (match && wanted && !certain) {
      const now = certaintyOf(wanted, merge(match.entry, details.facts));
      if (now === null) {
        similar.unshift(match.entry);
        continue;
      }
      certain = now !== "titolo";
    }
    const episode = findEpisode(details.episodes, position, seasonLayout(item));
    if (episode) {
      return {
        kind: "trovato",
        url: episodeUrl(account, episode.id, episode.ext),
        format: formatOf(episode.ext),
        entry: candidate,
        others: [...kept, ...candidates.slice(i + 1), ...versions],
        certain,
        next: nextOnServer(item, details.episodes, position),
      };
    }
    kept.push(candidate);
  }
  if (kept.length) return { kind: "episodio-mancante", entry: kept[0], others: [...kept.slice(1), ...versions] };
  if (failure) throw failure;
  return maybe(similar, "serie");
}

/**
 * La puntata dopo, solo se il server ce l'ha. La stagione nuova si prova quando
 * quella in corso è finita davvero, o quando non si sa quanto è lunga: con una
 * puntata mancante in mezzo, saltare alla stagione dopo racconterebbe il finale.
 */
function nextOnServer(item: Item, episodes: XtreamEpisode[], position: EpisodeRef): EpisodeRef | null {
  const layout = seasonLayout(item);
  const following = followingEpisode(item, position);
  if (following && findEpisode(episodes, following, layout)) return following;
  if (following && layout) return null;
  const nextSeason = { season: position.season + 1, episode: 1 };
  return findEpisode(episodes, nextSeason, layout) ? nextSeason : null;
}

function wantedFrom(item: Item): Wanted {
  return { titles: [item.title], year: item.year || null, tmdbId: item.tmdbId ?? null };
}

function allowed<T extends { adult: boolean }>(list: T[], search: XtreamSearch): T[] {
  return search.hideAdult ? list.filter((e) => !e.adult) : list;
}

/**
 * La ricerca nell'elenco, allargata un passo alla volta: prima il titolo della
 * libreria, poi quello originale (che costa una richiesta a TMDB), infine un
 * elenco appena scaricato, se quello salvato ha più di un giorno.
 */
async function lookUp<T extends Listed & { adult: boolean }>(
  item: Item,
  search: XtreamSearch,
  load: (maxAgeMs?: number) => Promise<Snapshot<T[]>>,
  series: boolean,
) {
  const wanted = wantedFrom(item);
  const find = (list: T[]) => findInList(wanted, allowed(list, search), lang, series);

  let snapshot = await load(search.fresh ? 0 : undefined);
  let result = find(snapshot.data);
  if (!result.same.length && search.originalTitle) {
    const original = await search.originalTitle().catch(() => null);
    if (original && titleKey(original) !== titleKey(item.title)) {
      wanted.titles.push(original);
      result = find(snapshot.data);
    }
  }
  if (!result.same.length && Date.now() - snapshot.at > STALE_AFTER_MS) {
    snapshot = await load(0);
    result = find(snapshot.data);
  }
  return { wanted, result };
}

function merge(entry: Listed, facts: XtreamFacts): XtreamFacts {
  return { tmdbId: entry.tmdbId ?? facts.tmdbId, years: [...new Set([...entry.years, ...facts.years])] };
}

/** Rilegge i dubbi alla luce delle schede: qualcuno si conferma, qualcuno esce. */
function settle(wanted: Wanted, checked: { match: Match<Listed>; facts: XtreamFacts | null }[]) {
  const same: Match<Listed>[] = [];
  const different: Listed[] = [];
  for (const { match, facts } of checked) {
    const entry = facts ? { ...match.entry, ...merge(match.entry, facts) } : match.entry;
    const certainty = certaintyOf(wanted, entry);
    if (certainty) same.push({ ...match, entry, certainty });
    else different.push(entry);
  }
  // Una conferma vale più di un punteggio alto senza conferma.
  same.sort((a, b) => Number(a.certainty === "titolo") - Number(b.certainty === "titolo") || b.score - a.score);
  return { same, different };
}

/**
 * Stesso titolo, anni diversi, e la libreria non dice quale: sono due film, e
 * tirare a indovinare farebbe partire quello sbagliato una volta su due.
 */
function isAmbiguous(same: Match<Listed>[]): boolean {
  if (same[0].certainty !== "titolo") return false;
  return new Set(same.flatMap((m) => m.entry.years)).size > 1;
}

function maybe(entries: Listed[], kind: XtreamPick["kind"]): XtreamOutcome {
  const unique = entries.filter((e, i) => entries.findIndex((other) => other.id === e.id) === i);
  return unique.length ? { kind: "forse", entries: unique.slice(0, 8).map((e) => toPick(e, kind)) } : { kind: "non-trovato" };
}

/** Con l'anno nel nome, se il server lo dà a parte: due *Aladdin* uguali non si distinguono. */
export function toPick(entry: Listed, kind: XtreamPick["kind"]): XtreamPick {
  const year = entry.years.at(0);
  const name = year && !entry.name.includes(String(year)) ? `${entry.name} (${year})` : entry.name;
  return { kind, id: entry.id, name, group: entry.group, ext: entry.ext ?? "" };
}

function formatOf(ext: string): StreamFormat {
  return ext === "m3u8" ? "hls" : "file";
}
