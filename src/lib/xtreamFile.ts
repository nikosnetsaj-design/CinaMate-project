import {
  XtreamError,
  httpImage,
  label,
  looksAdult,
  safeExt,
  type XtreamChannel,
  type XtreamEpisode,
  type XtreamLogin,
  type XtreamMovie,
  type XtreamSeries,
} from "./xtream";
import type { ChannelList } from "./xtreamCatalog";

/**
 * Gli elenchi letti dal file `.m3u` dell'abbonamento.
 *
 * È la strada per un server che una pagina `https` non può chiamare. Il file lo
 * scarica il browser in una pagina a parte, dove quel divieto non vale, e qui se
 * ne ricavano gli stessi elenchi che avrebbe dato il server, con gli stessi
 * numeri: il canale 101 resta il 101, e i preferiti restano buoni.
 *
 * Un file così può pesare cento megabyte e ripete utente e password a ogni riga.
 * Si legge a pezzi, e di ogni indirizzo si tiene solo il numero: le credenziali
 * restano in un posto solo, nell'account.
 */

export interface PlaylistFile {
  login: XtreamLogin;
  live: ChannelList;
  movies: XtreamMovie[];
  series: XtreamSeries[];
  /** Le puntate, per id di serie. */
  episodes: Record<string, XtreamEpisode[]>;
}

const SLICE_BYTES = 1024 * 1024;

/** `onProgress` riceve quanta parte del file è già letta, da 0 a 1. */
export async function readPlaylistFile(file: Blob, onProgress?: (done: number) => void): Promise<PlaylistFile> {
  // Il server risponde con un file vuoto a chi sbaglia utente o password.
  if (!file.size) throw new XtreamError("file-vuoto");
  const decoder = new TextDecoder();
  const collector = collectEntries();
  let rest = "";
  for (let start = 0; start < file.size; start += SLICE_BYTES) {
    const last = start + SLICE_BYTES >= file.size;
    const bytes = await file.slice(start, start + SLICE_BYTES).arrayBuffer();
    const text = rest + decoder.decode(bytes, { stream: !last });
    // Un film scelto per sbaglio pesa gigabyte: ci si ferma al primo pezzo.
    if (start === 0 && !/^\s*#EXT/i.test(text)) throw new XtreamError(text.trim() ? "file-non-valido" : "file-vuoto");
    const lines = text.split("\n");
    rest = last ? "" : (lines.pop() ?? "");
    for (const line of lines) collector.read(line.trim());
    onProgress?.(Math.min(1, (start + SLICE_BYTES) / file.size));
  }
  return collector.finish();
}

interface EntryInfo {
  name: string;
  logo: string;
  group: string;
}

function collectEntries() {
  const channels = new Map<string, XtreamChannel>();
  const movies = new Map<string, XtreamMovie>();
  const series = new Map<string, XtreamSeries>();
  const episodes = new Map<string, XtreamEpisode[]>();
  const adultGroups = new Map<string, boolean>();
  let info: EntryInfo | null = null;
  let source: StreamAddress | null = null;
  let addresses = 0;

  function isAdult(group: string): boolean {
    let adult = adultGroups.get(group);
    if (adult === undefined) adultGroups.set(group, (adult = looksAdult(group)));
    return adult;
  }

  function add({ name, logo, group }: EntryInfo, stream: StreamAddress) {
    const { id, ext } = stream;
    const adult = isAdult(group);
    if (stream.kind === "canale") {
      const known = channels.get(id);
      if (!known) channels.set(id, { id, name: name || id, logo, categories: group ? [group] : [], adult });
      else if (group && !known.categories.includes(group)) {
        // Lo stesso canale in due categorie è scritto due volte.
        known.categories.push(group);
        known.adult ||= adult;
      }
    } else if (stream.kind === "film") {
      if (!movies.has(id)) movies.set(id, { id, name: name || id, years: [], tmdbId: null, ext: safeExt(ext), group, adult });
    } else {
      const place = readEpisodeName(name);
      if (!place) return;
      const title = place.series || group;
      const seriesId = `${group}|${title}`;
      if (!series.has(seriesId)) series.set(seriesId, { id: seriesId, name: title, years: [], tmdbId: null, group, adult });
      const list = episodes.get(seriesId) ?? [];
      list.push({ id, season: place.season, episode: place.episode, title: place.title, ext: safeExt(ext) });
      episodes.set(seriesId, list);
    }
  }

  return {
    read(line: string) {
      if (/^#EXTINF:/i.test(line)) {
        info = readInfo(line);
      } else if (/^#EXTGRP:/i.test(line)) {
        if (info) info.group ||= label(line.slice(8));
      } else if (line && !line.startsWith("#")) {
        addresses++;
        const stream = readStreamAddress(line);
        source ??= stream;
        // Un file è di un abbonamento solo: una riga con altre credenziali è di
        // qualcun altro, e il suo numero qui non vorrebbe dire niente.
        if (info && stream && stream.username === source?.username && stream.password === source.password) add(info, stream);
        info = null;
      }
    },

    finish(): PlaylistFile {
      if (!source) throw new XtreamError(addresses ? "file-non-valido" : "file-vuoto");
      const live = [...channels.values()];
      const groups = new Set(live.flatMap((c) => c.categories));
      for (const list of episodes.values()) list.sort((a, b) => a.season - b.season || a.episode - b.episode);
      return {
        login: { server: source.server, username: source.username, password: source.password },
        live: { categories: [...groups].map((name) => ({ id: name, name })), channels: live },
        movies: [...movies.values()],
        series: [...series.values()],
        episodes: Object.fromEntries(episodes),
      };
    },
  };
}

/**
 * `#EXTINF:-1 tvg-name="…" tvg-logo="…" group-title="…",Nome`. Il nome comincia
 * alla prima virgola dopo gli attributi: ce ne possono essere anche fra le
 * virgolette, e un titolo può averne di sue.
 */
function readInfo(line: string): EntryInfo {
  const attributes = new Map<string, string>();
  let end = 0;
  for (const match of line.matchAll(/([a-z0-9-]+)="([^"]*)"/gi)) {
    attributes.set(match[1].toLowerCase(), match[2]);
    end = match.index + match[0].length;
  }
  const comma = line.indexOf(",", end);
  return {
    name: label(comma < 0 ? "" : line.slice(comma + 1)) || label(attributes.get("tvg-name")),
    logo: httpImage(attributes.get("tvg-logo")),
    group: label(attributes.get("group-title")),
  };
}

interface StreamAddress extends XtreamLogin {
  kind: "canale" | "film" | "puntata";
  id: string;
  ext: string;
}

const ADDRESS = /^(https?:\/\/[^/\s]+(?:\/[^/\s]+)*?)\/(?:(live|movie|series)\/)?([^/\s]+)\/([^/\s]+)\/(\d+)(?:\.([a-z0-9]+))?(?:[?#]\S*)?$/i;

/**
 * Gli indirizzi di un server Xtream: `…/movie/utente/password/123.mp4`. I canali
 * si scrivono anche senza `live` e senza estensione. Tutto il resto non lo è.
 */
function readStreamAddress(line: string): StreamAddress | null {
  const match = ADDRESS.exec(line);
  if (!match) return null;
  const [, server, folder, username, password, id, ext = ""] = match;
  const kinds = { live: "canale", movie: "film", series: "puntata" } as const;
  const typed = folder?.toLowerCase() as keyof typeof kinds | undefined;
  const isStream = !ext || /^(ts|m3u8)$/i.test(ext);
  return {
    kind: typed ? kinds[typed] : isStream ? "canale" : "film",
    server: tidyServer(server),
    username: decode(username),
    password: decode(password),
    id,
    ext,
  };
}

/** Senza la porta che non serve scrivere: `http://server:80` è `http://server`. */
function tidyServer(server: string): string {
  try {
    const url = new URL(server);
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return server;
  }
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    // Una password con un `%` scritto così com'è.
    return part;
  }
}

const EPISODE_PATTERNS = [
  /^(.*?)[\s._:|-]*\bS(?:eason|tagione)?[\s._-]*(\d{1,4})[\s._,-]*E(?:p(?:isodio|isode)?)?[\s._-]*(\d{1,4})(?!\d)(.*)$/i,
  /^(.*?)[\s._:|-]*\b(\d{1,2})x(\d{1,3})(?!\d)(.*)$/i,
];

/**
 * «La casa S01 E02», «La casa - S01E02 - Il colpo», «La casa 1x02». Nel file una
 * puntata è solo il suo nome: se non dice quale è, non si potrebbe mai aprire
 * quella giusta, e resta fuori.
 */
function readEpisodeName(name: string) {
  for (const pattern of EPISODE_PATTERNS) {
    const match = pattern.exec(name);
    if (match) {
      const [, series, season, episode, title] = match;
      return { series: series.trim(), season: Number(season), episode: Number(episode), title: title.replace(/^[\s._:|-]+/, "").trim() };
    }
  }
  return null;
}
