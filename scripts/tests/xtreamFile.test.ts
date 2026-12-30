/**
 * Gli elenchi letti dal file `.m3u`: la strada per un server che una pagina
 * https non può chiamare. Il file lo scrive il pannello di qualcun altro, quindi
 * qui c'è quello che si trova davvero: virgole e virgolette nei nomi, lo stesso
 * canale due volte, righe di un altro abbonamento, serie senza un loro numero.
 */
import "fake-indexeddb/auto";

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
let calls = 0;
(globalThis as any).fetch = async () => {
  calls++;
  throw new TypeError("Failed to fetch");
};

const { readPlaylistFile } = await import("../../src/lib/xtreamFile.ts");
const { XtreamError } = await import("../../src/lib/xtream.ts");
const catalog = await import("../../src/lib/xtreamCatalog.ts");
const { findOnXtream } = await import("../../src/player/findOnXtream.ts");

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const reason = (work: Promise<unknown>) =>
  work.then(
    () => "riuscita",
    (e: unknown) => (e instanceof XtreamError ? e.failure : `altro: ${String(e)}`),
  );

const SERVER = "http://tv.esempio.test:8080";
const MINE = "mario/p%26ss";
/** Una voce come la scrivono i pannelli, con gli a capo di Windows. */
const row = (name: string, group: string, path: string, logo = "") =>
  `#EXTINF:-1 tvg-id="" tvg-name="${name}" tvg-logo="${logo}" group-title="${group}",${name}\r\n${SERVER}/${path}\r\n`;

const FILE = [
  "#EXTM3U\r\n",
  row("Rai 1 HD", "Italia", `${MINE}/101`, "https://img.test/rai1.png"),
  row("Rai 1 HD", "Preferiti, tutti", `live/${MINE}/101.ts`),
  row("Notte", "XXX +18", `live/${MINE}/102.m3u8`, "javascript:alert(1)"),
  row("Il buono, il brutto, il cattivo (1966)", "Film &amp; altro", `movie/${MINE}/501.mkv`),
  row('The "Best" Movie', "Film", `movie/${MINE}/502.mp4`),
  row("Breaking Bad S01 E05", "Serie", `series/${MINE}/905.mkv`),
  row("Breaking Bad - S01E01 - Pilot", "Serie", `series/${MINE}/901.mp4`),
  row("Breaking Bad S02E01E02", "Serie", `series/${MINE}/921.mp4`),
  row("Breaking Bad: speciale", "Serie", `series/${MINE}/999.mp4`),
  `#EXTINF:-1,1x02 Il colpo\r\n#EXTGRP:La casa\r\n${SERVER}/series/${MINE}/930.mp4\r\n`,
  row("Di un altro", "Film", "movie/luigi/altra/777.mp4"),
  "#EXTINF:-1,Altrove\r\nhttps://altro.test/film.mp4",
].join("");

console.log("— Il file");
const file = await readPlaylistFile(new Blob([FILE]));
{
  check("dal file si ricava l'account", same(file.login, { server: SERVER, username: "mario", password: "p&ss" }), JSON.stringify(file.login));
  const [one, night] = file.live.channels;
  check("lo stesso canale in due categorie è uno solo", file.live.channels.length === 2 && one.id === "101" && same(one.categories, ["Italia", "Preferiti, tutti"]));
  check("logo solo da un indirizzo, categoria per adulti riconosciuta", one.logo === "https://img.test/rai1.png" && night.logo === "" && night.adult && !one.adult);
  check("le categorie sono quelle dei canali, non quelle dei film", same(file.live.categories.map((c) => c.name), ["Italia", "Preferiti, tutti", "XXX +18"]));
  check("virgole e virgolette restano nel titolo", same(file.movies.map((m) => [m.id, m.name, m.ext, m.group]), [["501", "Il buono, il brutto, il cattivo (1966)", "mkv", "Film & altro"], ["502", 'The "Best" Movie', "mp4", "Film"]]), JSON.stringify(file.movies));
  check("righe di altri abbonamenti e altri siti restano fuori", !file.movies.some((m) => m.name === "Di un altro" || m.name === "Altrove"));
  check("le puntate tornano una serie, in ordine", same(file.series.map((s) => s.name), ["Breaking Bad", "La casa"]) && same(file.episodes[file.series[0].id].map((e) => `${e.season}x${e.episode}:${e.id}`), ["1x1:901", "1x5:905", "2x1:921"]), JSON.stringify(file.episodes));
  check("una puntata senza numero non si inventa", !JSON.stringify(file.episodes).includes("999"));
  check("utente e password restano solo nell'account", !JSON.stringify({ ...file, login: null }).includes("mario"));
}
{
  const read = (text: string | Uint8Array<ArrayBuffer>) => reason(readPlaylistFile(new Blob([text])));
  const answers = await Promise.all([read(""), read(" \r\n "), read("#EXTM3U\r\n"), read("<html>ciao</html>"), read("#EXTM3U\n#EXTINF:-1,A\nhttps://x.test/a.m3u8"), read(new Uint8Array(3_000_000))]);
  check("vuoto: di solito sono utente o password", same(answers.slice(0, 3), ["file-vuoto", "file-vuoto", "file-vuoto"]), answers.join(" "));
  check("un altro file si riconosce", same(answers.slice(3), ["file-non-valido", "file-non-valido", "file-non-valido"]), answers.join(" "));

  // Più di un pezzo da un mega: una lettera accentata può cadere sul taglio.
  const many = 30_000;
  const steps: number[] = [];
  const big = await readPlaylistFile(new Blob(["#EXTM3U\n", ...Array.from({ length: many }, (_, i) => row(`Città ${i} è già qui`, "Perché", `movie/${MINE}/${i + 1}.mp4`))]), (done) => steps.push(done));
  check("un file grande si legge a pezzi, senza perdere una lettera", big.movies.length === many && big.movies.every((m, i) => m.name === `Città ${i} è già qui` && m.group === "Perché"));
  check("e dice a che punto è", steps.length > 2 && steps.at(-1) === 1 && steps.every((s, i) => i === 0 || s > steps[i - 1]), steps.map((s) => s.toFixed(2)).join(" "));
}

console.log("— Gli elenchi salvati");
{
  const account = { ...file.login, id: "f1", via: "file" as const };
  check("prima del file non c'è niente, e si dice cosa fare", (await reason(catalog.loadChannels(account))) === "elenco-mancante");
  check("gli elenchi si dicono salvati quando lo sono tutti", await catalog.saveFileCatalog(account, file));

  const realNow = Date.now;
  Date.now = () => realNow() + 400 * 86_400_000;
  const later = await catalog.loadChannels(account);
  Date.now = realNow;
  check("un file non scade, nemmeno dopo un anno", later.data.channels.length === 2);

  const at = { season: 1, episode: 1 };
  const item = (over: object) => ({ id: "t1", kind: "film", links: [], seen: 0, ...over }) as any;
  const western = await findOnXtream(item({ title: "Il buono, il brutto, il cattivo", year: 1966, tmdbId: 429 }), { account }, at);
  check("«Guarda» trova il film", western.kind === "trovato" && western.url === `${SERVER}/movie/${MINE}/501.mkv` && western.certain, JSON.stringify(western));
  const undated = await findOnXtream(item({ title: 'The "Best" Movie', year: 2001 }), { account }, at);
  check("senza un anno lo trova lo stesso, ma non lo dà per certo", undated.kind === "trovato" && !undated.certain, JSON.stringify(undated));
  const show = item({ kind: "serie", title: "Breaking Bad", year: 2008, tmdbId: 1396, tmdbMediaType: "tv", seasons: 2, seasonEpisodes: [7, 13] });
  const pilot = await findOnXtream(show, { account }, at);
  check("e la puntata", pilot.kind === "trovato" && pilot.url === `${SERVER}/series/${MINE}/901.mp4`, JSON.stringify(pilot));
  check("quella che manca manca", (await findOnXtream(show, { account }, { season: 1, episode: 2 })).kind === "episodio-mancante");
  check("un titolo che non c'è non fa cercare altrove", (await findOnXtream(item({ title: "Altro", year: 2020 }), { account }, at)).kind === "non-trovato");
  check("al server non si chiede mai niente", calls === 0, `${calls} richieste`);

  catalog.forgetCatalog();
  check("scollegare cancella anche questi", (await reason(catalog.loadMovies(account))) === "elenco-mancante" && (await reason(catalog.loadSeriesDetails(account, file.series[0].id))) === "elenco-mancante");
}

console.log(failures === 0 ? "\nTutto a posto." : `\n${failures} prove fallite.`);
process.exit(failures === 0 ? 0 : 1);
