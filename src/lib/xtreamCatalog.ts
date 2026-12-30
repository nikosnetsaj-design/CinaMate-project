import { TTL, TieredCache } from "./persistentCache";
import type { PlaylistFile } from "./xtreamFile";
import {
  XtreamError,
  fetchChannels,
  fetchMovies,
  fetchSeries,
  fetchSeriesDetails,
  type XtreamAccount,
  type XtreamCategory,
  type XtreamChannel,
  type XtreamEpisode,
  type XtreamMovie,
  type XtreamSeries,
  type XtreamSeriesDetails,
} from "./xtream";

/**
 * Gli elenchi del server, tenuti sul dispositivo.
 *
 * Un catalogo intero sono decine di migliaia di voci: chiederlo a ogni
 * «Riproduci» vorrebbe dire aspettare dieci secondi ogni volta. Si scarica una
 * volta, si tiene una settimana, e si richiede quando serve davvero — un titolo
 * non trovato in un elenco vecchio, o il pulsante «Aggiorna».
 *
 * Quando gli elenchi vengono da un file non c'è niente da richiedere: valgono
 * finché non se ne sceglie uno nuovo (vedi `xtreamFile.ts`).
 *
 * La chiave è l'id a caso dell'account, mai l'indirizzo: qui dentro non c'è
 * niente che dica di chi sono le credenziali.
 */

export interface Snapshot<T> {
  /** Quando è stato scaricato. */
  at: number;
  data: T;
}

export interface ChannelList {
  categories: XtreamCategory[];
  channels: XtreamChannel[];
}

const channels = new TieredCache<Snapshot<ChannelList>>("xtream-canali", TTL.static);
const movies = new TieredCache<Snapshot<XtreamMovie[]>>("xtream-film", TTL.static);
const series = new TieredCache<Snapshot<XtreamSeries[]>>("xtream-serie", TTL.static);
/** Le puntate escono ogni settimana: tre ore, non sette giorni. */
const details = new TieredCache<XtreamSeriesDetails>("xtream-puntate", TTL.feed);
/** Le puntate di un file, tutte insieme: al server non si possono chiedere. */
const fileEpisodes = new TieredCache<Record<string, XtreamEpisode[]>>("xtream-file", TTL.forever);

/** Oltre quest'età un elenco è ancora buono da mostrare, ma va richiesto. */
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const pending = new Map<string, Promise<unknown>>();
/** Cresce a ogni scollegamento: quello che era in viaggio non si archivia più. */
let generation = 0;

/**
 * Un elenco non più vecchio di `maxAgeMs`, scaricato se serve.
 *
 * Chi lo chiede due volte insieme aspetta lo stesso scaricamento. Se la rete non
 * risponde e una copia vecchia c'è, vale la copia: meglio l'elenco di ieri che
 * nessun elenco.
 */
async function load<T>(
  cache: TieredCache<Snapshot<T>>,
  kind: string,
  account: XtreamAccount,
  download: (account: XtreamAccount) => Promise<T>,
  maxAgeMs: number,
): Promise<Snapshot<T>> {
  const saved = await cache.get(account.id);
  if (saved && (account.via === "file" || Date.now() - saved.at < maxAgeMs)) return saved;

  const key = `${kind}:${account.id}`;
  let task = pending.get(key) as Promise<Snapshot<T>> | undefined;
  if (!task) {
    const started = generation;
    task = download(account)
      .then((data) => {
        const snapshot = { at: Date.now(), data };
        if (started === generation) cache.set(account.id, snapshot);
        return snapshot;
      })
      .finally(() => pending.delete(key));
    pending.set(key, task);
  }
  try {
    return await task;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

export function loadChannels(account: XtreamAccount, maxAgeMs = STALE_AFTER_MS): Promise<Snapshot<ChannelList>> {
  return load(channels, "canali", account, (a) => fetchChannels(a), maxAgeMs);
}

export function loadMovies(account: XtreamAccount, maxAgeMs: number = TTL.static): Promise<Snapshot<XtreamMovie[]>> {
  return load(movies, "film", account, (a) => fetchMovies(a), maxAgeMs);
}

export function loadSeries(account: XtreamAccount, maxAgeMs: number = TTL.static): Promise<Snapshot<XtreamSeries[]>> {
  return load(series, "serie", account, (a) => fetchSeries(a), maxAgeMs);
}

/** L'elenco che c'è già sul dispositivo, senza chiedere niente al server. */
export async function savedTitles(account: XtreamAccount, kind: "film" | "serie"): Promise<(XtreamMovie | XtreamSeries)[]> {
  return (await (kind === "film" ? movies : series).get(account.id))?.data ?? [];
}

/**
 * Gli elenchi di un file al posto di quelli del server, o di quelli del file di
 * prima. Finisce quando sono sul disco, perché al server non si possono
 * richiedere. Falso se non ci stanno: valgono finché la pagina resta aperta.
 */
export async function saveFileCatalog(account: XtreamAccount, file: PlaylistFile): Promise<boolean> {
  const at = Date.now();
  const kept = await Promise.all([
    channels.save(account.id, { at, data: file.live }, TTL.forever),
    movies.save(account.id, { at, data: file.movies }, TTL.forever),
    series.save(account.id, { at, data: file.series }, TTL.forever),
    fileEpisodes.save(account.id, file.episodes),
  ]);
  return kept.every(Boolean);
}

export async function loadSeriesDetails(account: XtreamAccount, seriesId: string, fresh = false): Promise<XtreamSeriesDetails> {
  if (account.via === "file") {
    const episodes = (await fileEpisodes.get(account.id))?.[seriesId];
    if (!episodes) throw new XtreamError("elenco-mancante");
    return { episodes, facts: { tmdbId: null, years: [] } };
  }
  const key = `${account.id}:${seriesId}`;
  const saved = fresh ? undefined : await details.get(key);
  if (saved) return saved;
  const started = generation;
  const answer = await fetchSeriesDetails(account, seriesId);
  if (started === generation) details.set(key, answer);
  return answer;
}

/**
 * I tre elenchi, uno dopo l'altro: molti pannelli contano le richieste e
 * rifiutano quelle che arrivano insieme. Uno che fallisce non ferma gli altri.
 *
 * Dopo un collegamento gira da solo, così il primo «Guarda» trova l'elenco dei
 * film già pronto invece di aspettarlo.
 */
export async function loadCatalog(
  account: XtreamAccount,
  options: { fresh?: boolean; onCount?: (list: "channels" | "movies" | "series", count: number | null) => void } = {},
): Promise<void> {
  const { fresh = false, onCount } = options;
  const maxAge = fresh ? 0 : undefined;
  if (fresh) details.clear();
  const live = await loadChannels(account, maxAge).catch(() => null);
  onCount?.("channels", live && live.data.channels.length);
  const film = await loadMovies(account, maxAge).catch(() => null);
  onCount?.("movies", film && film.data.length);
  const shows = await loadSeries(account, maxAge).catch(() => null);
  onCount?.("series", shows && shows.data.length);
}

/** Scollegarsi vuol dire non lasciare niente sul dispositivo. */
export function forgetCatalog(): void {
  generation++;
  pending.clear();
  channels.clear();
  movies.clear();
  series.clear();
  details.clear();
  fileEpisodes.clear();
}
