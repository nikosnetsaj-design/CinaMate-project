import type { XtreamEpisode } from "./xtream";

/**
 * Riconoscere un titolo della libreria nell'elenco di un server Xtream.
 *
 * La libreria dice «Il padrino - Parte II», 1974. Il server dice
 * `|IT| Il Padrino 2 (1974) FHD`, oppure `4K-IT - Il Padrino Parte II`, oppure
 * niente. Non c'è un codice comune su cui contare: qualche pannello riporta
 * l'id di TMDB, la maggior parte no.
 *
 * La regola che comanda su tutto il file: **far partire il film sbagliato è
 * peggio che non trovarlo.** Quindi un titolo parte da solo solo quando il nome
 * è lo stesso e l'anno non lo smentisce; quello che ci somiglia soltanto si
 * propone, e a scegliere è chi guarda.
 */

// ---------------------------------------------------------------------------
// Dal titolo alla chiave di confronto
// ---------------------------------------------------------------------------

/**
 * Dizionari di parole che arrivano da fuori: `Map` e non oggetti, perché in un
 * oggetto `constructor` c'è sempre, e un titolo può contenere qualunque parola.
 */
function dictionary<T>(entries: Record<string, T>): Map<string, T> {
  return new Map(Object.entries(entries));
}

/** Lettere che la scomposizione Unicode non separa dal loro segno. */
const LETTERS = dictionary({ ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d" });

export function foldWords(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[ßæœøłđ]/g, (c) => LETTERS.get(c) ?? c)
    // «E.T.» e «S.W.A.T.» sono una parola sola, qualunque cosa dicano i punti.
    .replace(/(^|[^\p{L}])((?:\p{L}\.){2,})/gu, (_, before: string, acronym: string) => before + acronym.replaceAll(".", ""))
    .replace(/&/g, " and ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const ROMAN = dictionary({
  ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10", xi: "11", xii: "12", xiii: "13",
});
const NUMBER_WORDS = dictionary({
  uno: "1", prima: "1", primo: "1", one: "1", i: "1",
  due: "2", seconda: "2", secondo: "2", two: "2",
  tre: "3", terza: "3", terzo: "3", three: "3",
  quattro: "4", four: "4", cinque: "5", five: "5", sei: "6", six: "6",
  sette: "7", seven: "7", otto: "8", eight: "8", nove: "9", nine: "9", dieci: "10", ten: "10",
});
const PART_WORDS = new Set(["parte", "part", "pt", "capitolo", "chapter", "volume", "vol", "episodio", "episode"]);

function partNumber(word: string | undefined): string | null {
  if (!word) return null;
  if (/^\d{1,2}$/.test(word)) return String(Number(word));
  return ROMAN.get(word) ?? NUMBER_WORDS.get(word) ?? null;
}

/**
 * Due titoli sono lo stesso quando danno la stessa chiave.
 *
 * Le parole si attaccano senza spazi, così `Spider-Man`, `Spider Man` e
 * `Spiderman` coincidono. Un seguito è un numero comunque sia scritto: «Parte
 * II», «Vol. 2», «Capitolo due» e «2». Le regole valgono per tutti e due i
 * titoli confrontati, quindi una sostituzione di troppo («Malcolm X») non cambia
 * il risultato.
 */
export function keyOf(words: string[]): string {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    // «Fast & Furious», «Fast and Furious», «Fast e Furious». Solo in mezzo: in
    // fondo è parte del nome, come in *WALL·E*.
    if ((word === "e" || word === "and") && i > 0 && i < words.length - 1) continue;
    const part = PART_WORDS.has(word) ? partNumber(words[i + 1]) : null;
    if (part) {
      out.push(part);
      i++;
    } else {
      out.push(i > 0 ? (ROMAN.get(word) ?? word) : word);
    }
  }
  return out.join("");
}

export function titleKey(title: string): string {
  return keyOf(foldWords(title));
}

// ---------------------------------------------------------------------------
// I nomi come li scrive un fornitore
// ---------------------------------------------------------------------------

export type Quality = "cam" | "sd" | "hd" | "fhd" | "uhd";

const LANGUAGES = dictionary({
  it: "it", ita: "it", italian: "it", italiano: "it", italia: "it", italy: "it",
  en: "en", eng: "en", english: "en", uk: "en", us: "en", usa: "en",
  fr: "fr", fra: "fr", french: "fr", de: "de", ger: "de", deu: "de", german: "de",
  es: "es", esp: "es", spa: "es", spanish: "es", latino: "es", lat: "es",
  pt: "pt", por: "pt", br: "pt", nl: "nl", pl: "pl", tr: "tr", ru: "ru", ro: "ro", ar: "ar", al: "sq", alb: "sq", gr: "el",
});
const QUALITIES = dictionary<Quality>({
  "8k": "uhd", "4k": "uhd", uhd: "uhd", "2160p": "uhd",
  fhd: "fhd", fullhd: "fhd", "1080p": "fhd", "1080i": "fhd",
  hd: "hd", "720p": "hd", hq: "hd",
  sd: "sd", lq: "sd", "576p": "sd", "480p": "sd",
  cam: "cam", hdcam: "cam", camrip: "cam", hdts: "cam", telesync: "cam",
});
/** Parole che descrivono il file, non il film. */
const FILE_WORDS = new Set([
  "hdr", "hdr10", "dv", "hevc", "h264", "h265", "x264", "x265", "avc", "10bit", "bluray", "bdrip", "brrip", "webrip",
  "webdl", "web", "hdtv", "dvdrip", "remux", "aac", "ac3", "dts", "atmos", "multi", "dual", "sub", "subs", "subita", "vost",
  "proper", "repack", "extended", "remastered", "uncut", "unrated", "directorscut", "mp4", "mkv", "avi",
]);
const SUBTITLED = new Set(["sub", "subs", "subita", "vost"]);
const SEASON_WORDS = new Set(["stagione", "season"]);

function isTag(word: string): boolean {
  return LANGUAGES.has(word) || QUALITIES.has(word) || FILE_WORDS.has(word);
}

/** Un anno di uscita credibile: «2049» in *Blade Runner 2049* non lo è. */
function yearIn(word: string | undefined): number | null {
  if (!word || !/^(?:19|20)\d{2}$/.test(word)) return null;
  const year = Number(word);
  return year <= new Date().getFullYear() + 2 ? year : null;
}

export interface ProviderName {
  /**
   * Ogni lettura possibile del nome. Più d'una perché un nome solo non basta a
   * decidere: `IT - Capitolo due` è «Capitolo due» in italiano o *It*? `Wonder
   * Woman 1984` è del 1984? Se ne tengono tutte, e decide il confronto.
   */
  readings: { key: string; year: number | null }[];
  /** Tutte le parole, per il confronto approssimato. */
  words: string[];
  language: string | null;
  quality: Quality | null;
  subtitled: boolean;
}

export function readProviderName(raw: string, series = false): ProviderName {
  const found: ProviderName = { readings: [], words: [], language: null, quality: null, subtitled: false };
  let bracketYear: number | null = null;

  const note = (word: string) => {
    if (SUBTITLED.has(word)) found.subtitled = true;
    if (word === "subita") found.language ??= "it";
    found.language ??= LANGUAGES.get(word) ?? null;
    found.quality ??= QUALITIES.get(word) ?? null;
  };

  // Le grafie composte diventano una parola sola prima di dividere.
  const text = raw
    .normalize("NFKC")
    .replace(/\bh\.?26([45])\b/gi, "h26$1")
    .replace(/\bweb-dl\b/gi, "webdl")
    .replace(/\bblu-ray\b/gi, "bluray")
    .replace(/\bfull hd\b/gi, "fullhd")
    .replace(/\bdirector['’]?s cut\b/gi, "directorscut")
    // Una parentesi che contiene solo anno ed etichette sparisce; una che
    // contiene parole resta: «(500) giorni insieme» è un titolo.
    .replace(/[([{]([^()[\]{}]*)[)\]}]/g, (_, inner: string) => {
      const words = foldWords(inner);
      if (!words.every((w) => isTag(w) || yearIn(w) !== null)) return ` ${inner} `;
      for (const word of words) {
        note(word);
        bracketYear ??= yearIn(word);
      }
      return " ";
    });

  const variants = [text];
  // `IT - `, `4K-IT | `, `NF: `: una sigla in testa. Si toglie, ma la lettura
  // con la sigla resta: *JFK - Un caso ancora aperto* comincia allo stesso modo.
  let rest = text;
  for (let round = 0; round < 3; round++) {
    const prefix = /^[\s|]*([\p{L}\p{N}][\p{L}\p{N}+&/. -]{0,14}?)\s*(?:[|:]|\s[-–—]\s|[-–—]\s)\s*(?=\S)/u.exec(rest);
    if (!prefix) break;
    const words = foldWords(prefix[1]);
    const isCode = prefix[1].length <= 10 && prefix[1] === prefix[1].toUpperCase();
    if (!words.every(isTag) && !isCode) break;
    words.forEach(note);
    rest = rest.slice(prefix[0].length);
    variants.push(rest);
  }
  for (const variant of [...variants]) {
    const halves = variant.split(/\s\/\s|\saka\s/i);
    if (halves.length > 1) variants.push(...halves);
  }

  const add = (words: string[], year: number | null) => {
    const key = keyOf(words);
    if (key && !found.readings.some((r) => r.key === key && r.year === year)) found.readings.push({ key, year });
  };

  for (const variant of variants) {
    const words = foldWords(variant);
    if (!words.length) continue;
    if (words.length > found.words.length) found.words = words;
    add(words, bracketYear);

    // I nomi da file (`Titolo.1974.1080p.BluRay`) finiscono dove cominciano le
    // etichette: tutto quello che segue non è più titolo.
    let end = words.findIndex((w, i) => i > 0 && (QUALITIES.has(w) || (FILE_WORDS.has(w) && w !== "web" && w !== "sub")));
    if (end < 0) end = words.length;
    words.slice(end).forEach((w) => isTag(w) && note(w));
    while (end > 1 && isTag(words[end - 1])) note(words[--end]);
    add(words.slice(0, end), bracketYear);

    // Qualche fornitore pubblica una voce per stagione: `Titolo S02`, `Titolo
    // Stagione 2`. È sempre la stessa serie, e la stagione si cerca dentro.
    if (series) {
      const before = end;
      while (end > 1 && /^s\d{1,2}$/.test(words[end - 1])) end--;
      if (end > 2 && /^\d{1,2}$/.test(words[end - 1]) && SEASON_WORDS.has(words[end - 2])) end -= 2;
      if (end !== before) add(words.slice(0, end), bracketYear);
    }

    // Un anno in coda può essere l'anno o il titolo. Se fra parentesi ce n'è un
    // altro, è il titolo: *Wonder Woman 1984 (2020)*.
    const year = end > 1 ? yearIn(words[end - 1]) : null;
    if (year !== null && (bracketYear === null || bracketYear === year)) {
      end--;
      while (end > 1 && isTag(words[end - 1])) note(words[--end]);
      add(words.slice(0, end), year);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Il confronto
// ---------------------------------------------------------------------------

/** Quello che si cerca: un titolo della libreria, in tutte le lingue note. */
export interface Wanted {
  titles: string[];
  year: number | null;
  tmdbId: number | null;
}

/** Una voce dell'elenco del server: film o serie, qui non fa differenza. */
export interface Listed {
  id: string;
  name: string;
  years: number[];
  tmdbId: number | null;
  group: string;
  ext?: string;
}

/**
 * Quanto è solido un accoppiamento.
 *
 * `id`: lo stesso codice TMDB. `anno`: stesso titolo, stesso anno. `vicino`:
 * un anno di differenza, che fra un paese e l'altro è normale. `titolo`: stesso
 * titolo e nessun anno da confrontare — il caso in cui *Aladdin* del 1992 e
 * *Aladdin* del 2019 si somigliano troppo.
 */
export type Certainty = "id" | "anno" | "vicino" | "titolo";

const CERTAINTY_ORDER: Certainty[] = ["id", "anno", "vicino", "titolo"];

/** Lo stesso titolo visto dagli anni e dall'id. `null`: sono due opere diverse. */
export function certaintyOf(wanted: Pick<Wanted, "year" | "tmdbId">, entry: { years: number[]; tmdbId: number | null }): Certainty | null {
  if (wanted.tmdbId && entry.tmdbId) return wanted.tmdbId === entry.tmdbId ? "id" : null;
  if (!wanted.year || !entry.years.length) return "titolo";
  const distance = Math.min(...entry.years.map((y) => Math.abs(y - (wanted.year ?? y))));
  return distance === 0 ? "anno" : distance === 1 ? "vicino" : null;
}

export interface Match<T extends Listed> {
  entry: T;
  certainty: Certainty;
  score: number;
}

export interface MatchResult<T extends Listed> {
  /** Le versioni dello stesso titolo, dalla più adatta. */
  same: Match<T>[];
  /** Quello che ci somiglia, da proporre e basta. */
  similar: T[];
}

const PLAYABLE_FILES = new Set(["mp4", "m4v", "mov", "webm", "m3u8"]);
const HOPELESS_FILES = new Set(["avi", "wmv", "flv", "ts", "mpg", "mpeg", "divx"]);

/**
 * Quale versione conviene provare per prima, a parità di film: nella lingua
 * dell'app, in un formato che il browser apre, in una qualità che regge. Il 4K
 * sta sotto al Full HD perché è quasi sempre HEVC, che metà dei browser rifiuta.
 */
export function versionScore(name: Pick<ProviderName, "language" | "quality" | "subtitled">, entry: Listed, language: string): number {
  const spoken = name.language ?? languageOf(entry.group);
  let score = spoken === null ? 0 : spoken === language ? 4 : -6;
  if (name.subtitled) score -= 2;
  if (entry.ext && PLAYABLE_FILES.has(entry.ext)) score += 3;
  if (entry.ext && HOPELESS_FILES.has(entry.ext)) score -= 3;
  score += { cam: -8, sd: 0, hd: 1, fhd: 2, uhd: -1 }[name.quality ?? "hd"];
  return score;
}

/** La lingua scritta nel nome di una categoria: `IT | AZIONE`, `Film italiani`. */
function languageOf(group: string): string | null {
  for (const word of foldWords(group)) {
    const language = LANGUAGES.get(word);
    if (language) return language;
  }
  return null;
}

/** Le parole che distinguono un titolo: numeri e quelle con più di due lettere. */
function significant(words: string[]): string[] {
  return words.filter((w) => w.length > 2 || /\d/.test(w));
}

const MAX_SIMILAR = 8;

/**
 * Cerca un titolo in un elenco intero.
 *
 * L'elenco può avere cinquantamila voci e leggerne ogni nome per bene costa un
 * secondo su un telefono: prima passa solo chi contiene la parola più lunga del
 * titolo, e la lettura completa tocca ai pochi rimasti.
 */
export function findInList<T extends Listed>(wanted: Wanted, list: T[], language: string, series = false): MatchResult<T> {
  const titles = wanted.titles.map(foldWords).filter((w) => w.length > 0);
  const keys = new Set(titles.map(keyOf));
  const anchors = titles.map((words) => words.reduce((a, b) => (b.length > a.length ? b : a)));

  const same: Match<T>[] = [];
  const similar: { entry: T; closeness: number }[] = [];
  for (const entry of list) {
    const sameId = Boolean(wanted.tmdbId && entry.tmdbId === wanted.tmdbId);
    const folded = compact(entry.name);
    if (!sameId && !anchors.some((anchor) => folded.includes(anchor))) continue;

    const name = readProviderName(entry.name, series);
    const equal = name.readings.filter((r) => keys.has(r.key));
    let certainty: Certainty | null = sameId ? "id" : null;
    for (const reading of equal) {
      const years = reading.year === null ? entry.years : [...entry.years, reading.year];
      const seen = certaintyOf(wanted, { years, tmdbId: entry.tmdbId });
      if (seen && (!certainty || CERTAINTY_ORDER.indexOf(seen) < CERTAINTY_ORDER.indexOf(certainty))) certainty = seen;
    }
    if (certainty) {
      same.push({ entry, certainty, score: versionScore(name, entry, language) });
      continue;
    }
    // Un titolo diverso di un altro anno non è un suggerimento, è rumore.
    const years = [...entry.years, ...name.readings.flatMap((r) => r.year ?? [])];
    if (!equal.length && certaintyOf(wanted, { years, tmdbId: null }) === null) continue;

    const words = new Set(significant(name.words.filter((w) => !isTag(w))));
    const closeness = Math.max(
      ...titles.map((title) => {
        const own = significant(title);
        const common = own.filter((w) => words.has(w)).length;
        return own.length ? common / Math.max(own.length, Math.min(words.size, own.length * 2)) : 0;
      }),
    );
    if (equal.length || closeness >= 0.5) similar.push({ entry, closeness: equal.length ? 1 : closeness });
  }

  same.sort((a, b) => CERTAINTY_ORDER.indexOf(a.certainty) - CERTAINTY_ORDER.indexOf(b.certainty) || b.score - a.score);
  similar.sort((a, b) => b.closeness - a.closeness);
  return { same, similar: similar.slice(0, MAX_SIMILAR).map((s) => s.entry) };
}

/** `|IT| Rai 1 ᴴᴰ` → ` it rai 1 hd`: uno spazio davanti a ogni parola. */
function spaced(value: string): string {
  return ` ${value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
}

/** La versione leggera di `foldWords`, per scartare in fretta: parole attaccate. */
function compact(value: string): string {
  return spaced(value).replaceAll(" ", "");
}

/**
 * Ricerca a mano in un elenco: ogni parola scritta deve cominciare una parola
 * del nome, così «ring» non trova «String». `rai1` trova anche `Rai 1`.
 */
export function searchList<T extends { name: string }>(query: string, list: T[], limit = Infinity): T[] {
  const words = foldWords(query);
  if (!words.length) return [];
  const joined = words.join("");
  const out: T[] = [];
  for (const entry of list) {
    if (out.length >= limit) break;
    const folded = spaced(entry.name);
    if (words.every((w) => folded.includes(` ${w}`)) || (joined.length > 2 && startsWord(folded, joined))) out.push(entry);
  }
  return out;
}

/** Se `joined` compare, a spazi tolti, a partire dall'inizio di una parola. */
function startsWord(folded: string, joined: string): boolean {
  const words = folded.trim().split(" ");
  return words.some((_, i) => words.slice(i, i + 4).join("").startsWith(joined));
}

// ---------------------------------------------------------------------------
// Le puntate
// ---------------------------------------------------------------------------

/**
 * La puntata chiesta, fra quelle che il server ha.
 *
 * Quando stagione e numero non ci sono, il motivo tipico è la numerazione: gli
 * anime si contano spesso di fila, senza stagioni. Se una delle due parti ha una
 * stagione sola, il conto si fa sul totale — nei due versi.
 */
export function findEpisode(
  episodes: XtreamEpisode[],
  wanted: { season: number; episode: number },
  layout: number[] | null,
): XtreamEpisode | null {
  const exact = episodes.filter((e) => e.season === wanted.season && e.episode === wanted.episode);
  if (exact.length) return exact.find((e) => PLAYABLE_FILES.has(e.ext)) ?? exact[0];

  const seasons = new Map<number, XtreamEpisode[]>();
  for (const entry of episodes) {
    if (entry.season > 0) seasons.set(entry.season, [...(seasons.get(entry.season) ?? []), entry]);
  }
  const groups = [...seasons.values()];

  if (groups.length === 1 && layout && wanted.season > 1 && layout.length >= wanted.season) {
    // Vale solo se quella stagione è chiaramente più lunga della prima: se no è
    // la prima e basta, e «il numero 23» sarebbe un'altra puntata.
    if (groups[0].length < layout[0] * 1.3) return null;
    const before = layout.slice(0, wanted.season - 1).reduce((a, b) => a + b, 0);
    return groups[0].find((e) => e.episode === before + wanted.episode) ?? null;
  }
  if (groups.length > 1 && (layout?.length ?? 1) === 1 && wanted.season === 1) {
    // Contare di fila ha senso solo se non manca niente in mezzo.
    const complete = groups.every((group, i) => group[0].season === i + 1 && group.every((e, j) => e.episode === j + 1));
    return complete ? (groups.flat()[wanted.episode - 1] ?? null) : null;
  }
  return null;
}
