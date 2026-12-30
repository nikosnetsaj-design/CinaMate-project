import { isRecord } from "./localStore";
import { readerFor } from "./pageReader";

/**
 * Il client Xtream: come un abbonamento IPTV elenca canali, film e serie.
 *
 * «Xtream» non è un servizio, è un formato: un indirizzo, un utente, una
 * password, e dietro un file solo — `player_api.php` — che risponde in JSON.
 * Una specifica ufficiale non esiste, quindi ogni campo si legge con cautela: i
 * numeri arrivano spesso come stringhe, un elenco può arrivare come oggetto, e
 * «credenziali sbagliate» è quasi sempre un 200.
 *
 * Vale la regola di sempre (PRODUCT.md §7): l'app non contiene, non propone e
 * non cerca nessun server. C'è solo quello che scrivi tu, con le tue credenziali.
 *
 * Tre limiti del browser, dichiarati qui perché decidono cosa si può promettere:
 *
 *   - da una pagina `https` un server che parla solo `http` non si può nemmeno
 *     chiamare: né per gli elenchi né per il video;
 *   - un server senza header CORS risponde, ma il browser non lascia leggere la
 *     risposta. Per gli elenchi la seconda strada è il lettore di pagine, che
 *     però vede utente e password: si usa solo con un sì esplicito;
 *   - utente e password stanno dentro ogni indirizzo. Per questo nessun errore
 *     di questo file contiene un indirizzo: finirebbe nel registro.
 */

export interface XtreamLogin {
  /** Indirizzo base senza barra finale: `https://host:porta`. */
  server: string;
  username: string;
  password: string;
}

export interface XtreamAccount extends XtreamLogin {
  /** Chiave della cache degli elenchi: a caso, così non dice niente di nessuno. */
  id: string;
  /** Gli elenchi passano dal lettore di pagine, con il sì di chi lo ha acceso. */
  viaReader: boolean;
}

/** Quello che il server dice dell'abbonamento. */
export interface XtreamProfile {
  /** Scadenza in millisecondi, o `null` quando non ce n'è una. */
  expiresAt: number | null;
  maxConnections: number | null;
  activeConnections: number | null;
  /** I formati che il server dichiara per i canali: `m3u8`, `ts`, `rtmp`. */
  formats: string[];
}

export type XtreamFailure =
  | "indirizzo"
  | "credenziali"
  | "scaduto"
  | "sospeso"
  | "rifiutato"
  | "occupato"
  | "non-xtream"
  | "solo-http"
  | "non-leggibile"
  | "lettore-mancante"
  | "troppo-tempo"
  | "non-raggiungibile";

export class XtreamError extends Error {
  readonly failure: XtreamFailure;
  /** La data di scadenza, quando il motivo è quella. */
  readonly expiresAt: number | null;

  constructor(failure: XtreamFailure, expiresAt: number | null = null) {
    // Il messaggio è il motivo e basta: un indirizzo Xtream contiene la password.
    super(failure);
    this.name = "XtreamError";
    this.failure = failure;
    this.expiresAt = expiresAt;
  }
}

// ---------------------------------------------------------------------------
// L'indirizzo, come lo si scrive e come lo si prova
// ---------------------------------------------------------------------------

export interface ParsedAddress {
  /** Il protocollo scritto, o `null` se non c'era. */
  scheme: "http" | "https" | null;
  host: string;
  port: string;
  /** Percorso prima di `player_api.php`, senza barra finale. Quasi sempre vuoto. */
  path: string;
  username: string;
  password: string;
}

/**
 * Legge quello che uno ha in mano: `server.tld:8080`, un indirizzo completo, o
 * il link della playlist (`…/get.php?username=…&password=…`), che contiene già
 * tutto. È la forma in cui l'abbonamento arriva quasi sempre, per messaggio.
 */
export function parseXtreamAddress(raw: string): ParsedAddress | null {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return null;
  const typed = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)?.[1].toLowerCase();
  if (typed !== undefined && typed !== "http" && typed !== "https") return null;

  // La porta si legge dal testo: `URL` toglie quella predefinita, e «:80»
  // scritto da qualcuno è un'informazione, non un dettaglio.
  const port = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@/?#]*@)?(?:\[[^\]]*\]|[^:/?#]+):(\d{1,5})(?=[/?#]|$)/i.exec(text)?.[1] ?? "";

  let url: URL;
  try {
    url = new URL(typed ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!url.hostname) return null;
  return {
    scheme: typed ?? null,
    host: url.hostname,
    port,
    path: url.pathname.replace(/\/[a-z_]+\.php$/i, "").replace(/\/+$/, ""),
    username: url.searchParams.get("username") ?? "",
    password: url.searchParams.get("password") ?? "",
  };
}

/**
 * Gli indirizzi da provare, nell'ordine.
 *
 * Gli abbonamenti arrivano quasi sempre scritti `http://…:8080`, e molti dei
 * loro server rispondono anche in `https`, sulla stessa porta o sulla 443. Da
 * una pagina `https` quella è l'unica possibilità che il video parta qui dentro,
 * quindi si prova per prima; `http` resta in coda solo dove è chiamabile.
 */
export function serversToTry(address: ParsedAddress, securePage: boolean, viaReader: boolean): string[] {
  const at = (scheme: "http" | "https", port: string) => {
    const isDefault = !port || (scheme === "https" ? port === "443" : port === "80");
    return `${scheme}://${address.host}${isDefault ? "" : `:${port}`}${address.path}`;
  };
  if (address.scheme === "https") return [at("https", address.port)];

  const secure = [at("https", address.port === "80" ? "" : address.port), at("https", "")];
  const plain = address.port === "443" ? [] : [at("http", address.port)];
  if (viaReader) return unique([...secure, ...plain]);
  if (securePage) return unique(secure);
  // Su una pagina http (il server di casa, lo sviluppo) vale quello che è scritto.
  return unique(address.scheme === "http" ? [...plain, ...secure] : [...secure, ...plain]);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function pageIsSecure(): boolean {
  return typeof location !== "undefined" && location.protocol === "https:";
}

/**
 * Se il video di questo server può partire dentro la pagina. Un `http` dentro
 * una pagina `https` no, mai: lì l'unica strada è un'altra app.
 */
export function canPlayHere(account: Pick<XtreamLogin, "server">, securePage = pageIsSecure()): boolean {
  return !(securePage && account.server.startsWith("http:"));
}

/** Il nome del server da mostrare: senza protocollo e senza credenziali. */
export function serverLabel(server: string): string {
  try {
    return new URL(server).host;
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Gli indirizzi che il server serve
// ---------------------------------------------------------------------------

function streamUrl(account: XtreamLogin, folder: "live" | "movie" | "series", id: string, ext: string): string {
  const user = encodeURIComponent(account.username);
  const pass = encodeURIComponent(account.password);
  return `${account.server}/${folder}/${user}/${pass}/${encodeURIComponent(id)}.${ext}`;
}

/**
 * Un canale, chiesto in `m3u8`. Il server lo offre anche come `ts` continuo, ma
 * nessun browser lo apre: quella forma serve solo alle app esterne.
 */
export function channelUrl(account: XtreamLogin, id: string, ext: "m3u8" | "ts" = "m3u8"): string {
  return streamUrl(account, "live", id, ext);
}

export function movieUrl(account: XtreamLogin, id: string, ext: string): string {
  return streamUrl(account, "movie", id, safeExt(ext));
}

export function episodeUrl(account: XtreamLogin, id: string, ext: string): string {
  return streamUrl(account, "series", id, safeExt(ext));
}

/** L'estensione arriva dal server e finisce in un indirizzo: solo lettere e cifre. */
function safeExt(ext: string): string {
  return /^[a-z0-9]{2,5}$/i.test(ext) ? ext.toLowerCase() : "mp4";
}

// ---------------------------------------------------------------------------
// Le richieste
// ---------------------------------------------------------------------------

const LOGIN_TIMEOUT_MS = 10_000;
/** Un catalogo di film sono decine di megabyte: dieci secondi non bastano. */
const LIST_TIMEOUT_MS = 90_000;
const PROBE_TIMEOUT_MS = 6_000;

interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function apiUrl(account: XtreamLogin, params: Record<string, string>): string {
  const query = new URLSearchParams({ username: account.username, password: account.password, ...params });
  return `${account.server}/player_api.php?${query.toString()}`;
}

interface Answer {
  status: number;
  body: string;
}

/**
 * Una richiesta con scadenza, che distingue «ho smesso io» da «non risponde».
 * Il corpo si legge qui dentro perché la scadenza copra anche lo scaricamento.
 */
async function timedFetch(url: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<Answer> {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    return { status: response.status, body: init.mode === "no-cors" ? "" : await response.text() };
  } catch (error) {
    if (expired) throw new XtreamError("troppo-tempo");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Se a quell'indirizzo c'è qualcuno, anche se non si lascia leggere. */
async function isAlive(server: string, signal?: AbortSignal): Promise<boolean> {
  try {
    // La radice del server, senza credenziali: per sapere se è acceso non servono.
    await timedFetch(`${server}/`, { mode: "no-cors" }, PROBE_TIMEOUT_MS, signal);
    return true;
  } catch {
    return false;
  }
}

async function request(account: XtreamAccount, params: Record<string, string>, options: RequestOptions = {}): Promise<unknown> {
  const { signal, timeoutMs = LIST_TIMEOUT_MS } = options;
  const target = apiUrl(account, params);
  let address = target;
  if (account.viaReader) {
    const relay = readerFor(target);
    if (!relay) throw new XtreamError("lettore-mancante");
    address = relay;
  } else if (!canPlayHere(account)) {
    throw new XtreamError("solo-http");
  }

  let answer: Answer;
  try {
    answer = await timedFetch(address, {}, timeoutMs, signal);
  } catch (error) {
    if (error instanceof XtreamError || signal?.aborted) throw error;
    // Il browser dà lo stesso errore per «spento» e «non ti lascio leggere»:
    // li distingue un secondo tentativo a cui basta che qualcuno risponda.
    if (account.viaReader) throw new XtreamError("non-raggiungibile");
    throw new XtreamError((await isAlive(account.server, signal)) ? "non-leggibile" : "non-raggiungibile");
  }

  if (answer.status === 401 || answer.status === 403) throw new XtreamError("rifiutato");
  if (answer.status === 429 || answer.status === 503) throw new XtreamError("occupato");
  if (answer.status < 200 || answer.status > 299) throw new XtreamError("non-xtream");
  try {
    return JSON.parse(answer.body);
  } catch {
    throw new XtreamError("non-xtream");
  }
}

// ---------------------------------------------------------------------------
// Il collegamento
// ---------------------------------------------------------------------------

/** Legge la risposta all'accesso, o lancia il motivo per cui non si entra. */
export function readProfile(value: unknown, now = Date.now()): XtreamProfile {
  const user = isRecord(value) && isRecord(value.user_info) ? value.user_info : null;
  if (!user) throw new XtreamError("non-xtream");

  const seconds = number(user.exp_date);
  const expiresAt = seconds && seconds > 0 ? seconds * 1000 : null;
  const status = text(user.status).toLowerCase();
  const denied = user.auth === false || number(user.auth) === 0 || (user.auth === undefined && !status);
  // Prima il motivo preciso: un abbonamento scaduto spesso risponde anche
  // `auth: 0`, e «password sbagliata» manderebbe a cercare l'errore altrove.
  // L'orologio del dispositivo conta solo se il server ha già detto di no: uno
  // indietro o avanti di un anno non deve chiudere un abbonamento valido.
  if (status === "expired" || (denied && expiresAt !== null && expiresAt < now)) throw new XtreamError("scaduto", expiresAt);
  if (status === "banned" || status === "disabled") throw new XtreamError("sospeso");
  if (denied) throw new XtreamError("credenziali");

  return {
    expiresAt,
    maxConnections: number(user.max_connections),
    activeConnections: number(user.active_cons),
    formats: Array.isArray(user.allowed_output_formats)
      ? user.allowed_output_formats.map((f) => text(f).toLowerCase()).filter(Boolean)
      : [],
  };
}

export async function fetchProfile(account: XtreamAccount, signal?: AbortSignal): Promise<XtreamProfile> {
  return readProfile(await request(account, {}, { signal, timeoutMs: LOGIN_TIMEOUT_MS }));
}

/** Dal motivo che spiega di più a quello che spiega di meno. */
const FAILURE_ORDER: XtreamFailure[] = [
  "scaduto",
  "sospeso",
  "credenziali",
  "rifiutato",
  "occupato",
  "non-leggibile",
  "non-xtream",
  "troppo-tempo",
  "non-raggiungibile",
];

export interface ConnectInput {
  address: string;
  username: string;
  password: string;
}

/**
 * Prova a entrare e dice con quale indirizzo ci è riuscito.
 *
 * Se nessuno risponde, l'errore è quello più utile fra quelli raccolti: con un
 * indirizzo `http` scritto su una pagina `https` il fatto che conta non è
 * «irraggiungibile» ma «parla solo http», perché cambia cosa conviene fare.
 */
export async function connectXtream(
  input: ConnectInput,
  options: { viaReader: boolean; signal?: AbortSignal; securePage?: boolean },
): Promise<{ login: XtreamLogin; profile: XtreamProfile }> {
  const { viaReader, signal, securePage = pageIsSecure() } = options;
  const address = parseXtreamAddress(input.address);
  if (!address) throw new XtreamError("indirizzo");
  const username = input.username.trim() || address.username;
  const password = input.password.trim() || address.password;
  if (!username || !password) throw new XtreamError("credenziali");

  const failures: XtreamError[] = [];
  for (const server of serversToTry(address, securePage, viaReader)) {
    const login: XtreamLogin = { server, username, password };
    try {
      const profile = await fetchProfile({ ...login, id: "", viaReader }, signal);
      return { login, profile };
    } catch (error) {
      if (signal?.aborted || !(error instanceof XtreamError)) throw error;
      // Chi ha risposto con un motivo suo ha chiuso la questione: provare le
      // altre porte ripeterebbe le stesse credenziali allo stesso server.
      if (["scaduto", "sospeso", "credenziali", "lettore-mancante"].includes(error.failure)) throw error;
      failures.push(error);
    }
  }

  const best = FAILURE_ORDER.map((kind) => failures.find((f) => f.failure === kind)).find(Boolean);
  const unreachable = !best || best.failure === "non-raggiungibile" || best.failure === "troppo-tempo";
  if (securePage && !viaReader && address.scheme !== "https" && unreachable) throw new XtreamError("solo-http");
  throw best ?? new XtreamError("non-raggiungibile");
}

// ---------------------------------------------------------------------------
// Gli elenchi
// ---------------------------------------------------------------------------

export interface XtreamCategory {
  id: string;
  name: string;
}

export interface XtreamChannel {
  id: string;
  name: string;
  logo: string;
  /** Le categorie a cui appartiene: qualche server ne dà più di una. */
  categories: string[];
  adult: boolean;
}

export interface XtreamMovie {
  id: string;
  name: string;
  years: number[];
  tmdbId: number | null;
  ext: string;
  /** Il nome della categoria: spesso è l'unico posto che dice la lingua. */
  group: string;
  adult: boolean;
}

export interface XtreamSeries {
  id: string;
  name: string;
  years: number[];
  tmdbId: number | null;
  group: string;
  adult: boolean;
}

export interface XtreamEpisode {
  id: string;
  season: number;
  episode: number;
  title: string;
  ext: string;
}

export interface XtreamProgramme {
  title: string;
  description: string;
  /** Millisecondi. */
  start: number;
  end: number;
}

type Row = Record<string, unknown>;

/** Un elenco, che sia arrivato come array o come oggetto con chiavi numeriche. */
function rows(value: unknown): Row[] {
  // Un accesso scaduto a metà sessione risponde così anche alle liste.
  if (isRecord(value) && isRecord(value.user_info) && number(value.user_info.auth) === 0) throw new XtreamError("credenziali");
  const list = Array.isArray(value) ? value : isRecord(value) ? Object.values(value) : [];
  return list.filter(isRecord);
}

function text(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function number(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", "#39": "'", "#039": "'" };

/** Qualche pannello salva i nomi già scappati per l'HTML: `Fast &amp; Furious`. */
function label(value: unknown): string {
  return text(value).replace(/&(#?\w+);/g, (whole, code: string) => ENTITIES[code.toLowerCase()] ?? whole);
}

function flag(value: unknown): boolean {
  return value === true || number(value) === 1;
}

function yearsOf(row: Row): number[] {
  const found = [row.year, row.releaseDate, row.release_date, row.releasedate]
    .map((v) => /\b(?:19|20)\d{2}\b/.exec(text(v))?.[0])
    .filter((y) => y !== undefined)
    .map(Number);
  return [...new Set(found)];
}

function tmdbOf(row: Row): number | null {
  const id = number(row.tmdb_id) ?? number(row.tmdb);
  return id && id > 0 ? id : null;
}

/**
 * Le categorie per adulti si riconoscono anche dal nome: `is_adult` manca in
 * molti pannelli, e affidarsi solo a quello lascerebbe il buco che un controllo
 * genitori non può avere.
 */
export function looksAdult(categoryName: string): boolean {
  return /(^|[^a-z0-9])(xxx|adult[ios]?|porn\w*|erotic\w*)([^a-z0-9]|$)|\+\s?18(\D|$)|(^|\D)18\s?\+/i.test(categoryName);
}

export function readCategories(value: unknown): XtreamCategory[] {
  return rows(value).flatMap((row) => {
    const id = text(row.category_id);
    return id ? [{ id, name: label(row.category_name) || id }] : [];
  });
}

export function readChannels(value: unknown, categories: XtreamCategory[]): XtreamChannel[] {
  const adultCategories = new Set(categories.filter((c) => looksAdult(c.name)).map((c) => c.id));
  return rows(value).flatMap((row) => {
    const id = text(row.stream_id);
    if (!id) return [];
    const own = Array.isArray(row.category_ids) ? row.category_ids.map(text).filter(Boolean) : [];
    const main = text(row.category_id);
    const all = unique(main ? [main, ...own] : own);
    return [{
      id,
      name: label(row.name) || id,
      logo: httpImage(row.stream_icon),
      categories: all,
      adult: flag(row.is_adult) || all.some((c) => adultCategories.has(c)),
    }];
  });
}

/** Solo immagini da un indirizzo: il valore finisce in `src`. */
function httpImage(value: unknown): string {
  const url = text(value);
  return /^https?:\/\//i.test(url) ? url : "";
}

function groupsById(categories: XtreamCategory[]): Map<string, string> {
  return new Map(categories.map((c) => [c.id, c.name]));
}

export function readMovies(value: unknown, categories: XtreamCategory[]): XtreamMovie[] {
  const groups = groupsById(categories);
  return rows(value).flatMap((row) => {
    const id = text(row.stream_id);
    if (!id) return [];
    const group = groups.get(text(row.category_id)) ?? "";
    return [{
      id,
      name: label(row.name) || label(row.title) || id,
      years: yearsOf(row),
      tmdbId: tmdbOf(row),
      ext: safeExt(text(row.container_extension)),
      group,
      adult: flag(row.is_adult) || looksAdult(group),
    }];
  });
}

export function readSeries(value: unknown, categories: XtreamCategory[]): XtreamSeries[] {
  const groups = groupsById(categories);
  return rows(value).flatMap((row) => {
    const id = text(row.series_id);
    if (!id) return [];
    const group = groups.get(text(row.category_id)) ?? "";
    return [{
      id,
      name: label(row.name) || label(row.title) || id,
      years: yearsOf(row),
      tmdbId: tmdbOf(row),
      group,
      adult: flag(row.is_adult) || looksAdult(group),
    }];
  });
}

/**
 * Le puntate di una serie. `episodes` è di norma un oggetto con la stagione come
 * chiave, ma con le stagioni numerate da zero diventa un array: PHP serializza
 * così. La stagione scritta nella puntata vince sulla chiave.
 */
export function readEpisodes(value: unknown): XtreamEpisode[] {
  const raw = isRecord(value) ? value.episodes : null;
  const groups: [string, unknown][] = Array.isArray(raw)
    ? raw.map((group, i) => [String(i), group])
    : isRecord(raw)
      ? Object.entries(raw)
      : [];
  return groups
    .flatMap(([key, group]) => {
      const list = Array.isArray(group) ? group : isRecord(group) ? Object.values(group) : [];
      return list.filter(isRecord).flatMap((row) => {
        const id = text(row.id);
        const episode = number(row.episode_num);
        const season = number(row.season) ?? number(key);
        if (!id || episode === null || season === null) return [];
        return [{ id, season, episode, title: label(row.title), ext: safeExt(text(row.container_extension)) }];
      });
    })
    .sort((a, b) => a.season - b.season || a.episode - b.episode);
}

/** Quello che distingue due opere con lo stesso titolo. */
export interface XtreamFacts {
  tmdbId: number | null;
  years: number[];
}

/**
 * Cosa sa il server di un titolo solo. L'elenco spesso non dice né l'anno né il
 * codice TMDB, la scheda quasi sempre sì: si chiede quando serve a togliere un
 * dubbio, non per ogni voce.
 */
export function readFacts(value: unknown): XtreamFacts {
  const info = isRecord(value) && isRecord(value.info) ? value.info : {};
  const data = isRecord(value) && isRecord(value.movie_data) ? value.movie_data : {};
  return { tmdbId: tmdbOf(info) ?? tmdbOf(data), years: [...new Set([...yearsOf(info), ...yearsOf(data)])] };
}

/**
 * Titoli e trame della guida arrivano in Base64 di UTF-8. Non tutti i pannelli
 * lo fanno: quando la decodifica non dà testo valido, il testo era già lì.
 */
export function decodeGuideText(value: unknown): string {
  const raw = text(value);
  if (!raw || raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return raw;
  try {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return Array.from(decoded).some(isControl) ? raw : decoded.trim();
  } catch {
    return raw;
  }
}

function isControl(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return code < 32 && code !== 9 && code !== 10 && code !== 13;
}

export function readGuide(value: unknown): XtreamProgramme[] {
  const list = isRecord(value) ? value.epg_listings : null;
  return (Array.isArray(list) ? list : [])
    .filter(isRecord)
    .flatMap((row) => {
      const start = number(row.start_timestamp);
      const end = number(row.stop_timestamp);
      const title = decodeGuideText(row.title);
      if (!start || !end || end <= start || !title) return [];
      return [{ title, description: decodeGuideText(row.description), start: start * 1000, end: end * 1000 }];
    })
    .sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------------------
// Le chiamate, una per elenco
// ---------------------------------------------------------------------------

/**
 * Le categorie sono un contorno: se il server non le dà, l'elenco resta
 * utilizzabile senza. Un errore di accesso invece va detto.
 */
async function categoriesOf(account: XtreamAccount, action: string, signal?: AbortSignal): Promise<XtreamCategory[]> {
  try {
    return readCategories(await request(account, { action }, { signal }));
  } catch (error) {
    if (signal?.aborted || (error instanceof XtreamError && error.failure === "credenziali")) throw error;
    return [];
  }
}

export async function fetchChannels(
  account: XtreamAccount,
  signal?: AbortSignal,
): Promise<{ categories: XtreamCategory[]; channels: XtreamChannel[] }> {
  const [categories, raw] = await Promise.all([
    categoriesOf(account, "get_live_categories", signal),
    request(account, { action: "get_live_streams" }, { signal }),
  ]);
  return { categories, channels: readChannels(raw, categories) };
}

export async function fetchMovies(account: XtreamAccount, signal?: AbortSignal): Promise<XtreamMovie[]> {
  const [categories, raw] = await Promise.all([
    categoriesOf(account, "get_vod_categories", signal),
    request(account, { action: "get_vod_streams" }, { signal }),
  ]);
  return readMovies(raw, categories);
}

export async function fetchSeries(account: XtreamAccount, signal?: AbortSignal): Promise<XtreamSeries[]> {
  const [categories, raw] = await Promise.all([
    categoriesOf(account, "get_series_categories", signal),
    request(account, { action: "get_series" }, { signal }),
  ]);
  return readSeries(raw, categories);
}

export interface XtreamSeriesDetails {
  episodes: XtreamEpisode[];
  facts: XtreamFacts;
}

export async function fetchSeriesDetails(account: XtreamAccount, seriesId: string, signal?: AbortSignal): Promise<XtreamSeriesDetails> {
  const raw = await request(account, { action: "get_series_info", series_id: seriesId }, { signal, timeoutMs: 30_000 });
  return { episodes: readEpisodes(raw), facts: readFacts(raw) };
}

export async function fetchMovieFacts(account: XtreamAccount, movieId: string, signal?: AbortSignal): Promise<XtreamFacts> {
  return readFacts(await request(account, { action: "get_vod_info", vod_id: movieId }, { signal, timeoutMs: 15_000 }));
}

export async function fetchGuide(account: XtreamAccount, channelId: string, signal?: AbortSignal): Promise<XtreamProgramme[]> {
  return readGuide(
    await request(account, { action: "get_short_epg", stream_id: channelId, limit: "4" }, { signal, timeoutMs: 15_000 }),
  );
}
