// Il lettore, per la parte che non si vede: a chi passa un video, che cosa dice
// quando non parte, e da dove riprende.
import "fake-indexeddb/auto";
import type { ErrorData } from "hls.js";
import type { Item } from "../../src/types";

await import("./messages.ts");

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};
(globalThis as any).window = { dispatchEvent: () => true };
Object.defineProperty(globalThis.navigator, "onLine", { value: true, configurable: true });

const { default: Hls } = await import("hls.js");
const ext = await import("../../src/lib/externalPlayer.ts");
const errors = await import("../../src/player/services/playerErrors.ts");
const history = await import("../../src/player/services/statsAndHistory.ts");
const { continueWatching } = await import("../../src/lib/continueWatching.ts");
const { chosenPosition } = await import("../../src/lib/linkHost.ts");

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
}

console.log("— Un'altra app");
{
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15";
  const kind = (userAgent: string, maxTouchPoints = 0) => ext.deviceKind({ userAgent, maxTouchPoints });
  check("iPhone", kind(IPHONE, 5) === "ios");
  check("iPad che si presenta come un Mac", kind(MAC, 5) === "ios");
  check("un Mac è un Mac", kind(MAC, 0) === "mac");
  check("Android", kind("Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 Chrome/150.0 Mobile Safari/537.36", 5) === "android");
  check("Windows: niente da proporre", kind("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10) === "altro" && ext.externalPlayers("https://a.test/x", "x", "altro").length === 0);

  const url = "http://tv.esempio.test:8080/movie/mario/p%26ss/501.mkv?x=1&y=2";
  const title = "Fast & Furious; parte #2";
  const ios = ext.externalPlayers(url, title, "ios");
  check("iPhone: VLC e Infuse", ios.map((p) => p.id).join() === "vlc,infuse");
  // Il ritorno è quello che conta: l'app riceve l'indirizzo decodificato una volta sola.
  const received = ios.map((p) => new URL(p.href.replace(/^[a-z-]+:/, "https:")).searchParams.get("url"));
  check("l'indirizzo arriva intero, con le sue & e i suoi %", received.every((r) => r === url), received.join(" | "));

  const android = ext.externalPlayers(url, title, "android");
  const fields = android.map((p) => p.href.slice(p.href.lastIndexOf("#Intent;") + 8).split(";"));
  check("Android: VLC per nome, poi a scelta", android.map((p) => p.id).join() === "vlc,scegli" && fields[0].includes("package=org.videolan.vlc") && !fields[1].some((f) => f.startsWith("package=")));
  check("Android: indirizzo e protocollo si ricompongono", android.every((p, i) => {
    const scheme = fields[i].find((f) => f.startsWith("scheme="))?.slice(7);
    return `${scheme}://${p.href.slice("intent://".length, p.href.lastIndexOf("#Intent;"))}` === url;
  }));
  check("Android: un titolo con ; e # non rompe il collegamento", fields.every((f) => f.at(-1) === "end" && f.includes(`S.title=${encodeURIComponent(title)}`)));

  const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0 Safari/537.36";
  const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0 Mobile/15E148 Safari/604.1";
  const HOME_SCREEN = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  check("il pulsante dice Safari solo a chi lo usa", [IPHONE, MAC, HOME_SCREEN].every((ua) => ext.isSafari(ua)) && ![CHROME, IPHONE_CHROME].some((ua) => ext.isSafari(ua)));
  const opens = (name: string, device: ReturnType<typeof kind>, userAgent: string) => ext.opensInBrowser(`http://a.test:8080/movie/u/p/${name}`, device, userAgent);
  check("un film in mp4 si apre in una scheda di ogni browser", opens("1.mp4", "altro", CHROME) && opens("1.mp4", "ios", IPHONE));
  check("una diretta solo dove c'è il motore di Safari", opens("1.m3u8", "ios", IPHONE_CHROME) && opens("1.m3u8", "mac", MAC) && !opens("1.m3u8", "mac", CHROME) && !opens("1.m3u8", "altro", CHROME));
  check("un mkv e un ts no: finirebbero fra i download", !opens("1.mkv", "ios", IPHONE) && !opens("1.ts", "ios", IPHONE) && !opens("1", "ios", IPHONE));

  const text = ext.playlistText(url, "Riga uno\nhttps://altro.test/trappola");
  check("la playlist ha una voce sola", text.trim().split("\n").length === 3 && text.trim().endsWith(url), JSON.stringify(text));
  check("il nome del file va bene ovunque", ext.playlistName("AC/DC: \"Live\"?") === "AC DC Live.m3u" && ext.playlistName("///") === "video.m3u", ext.playlistName("AC/DC: \"Live\"?"));
}

console.log("— Quando non parte");
{
  const { ErrorTypes, ErrorDetails } = Hls;
  const url = "https://tv.esempio.test/live/mario/segreto-1/101.m3u8";
  const failure = (over: Record<string, unknown>) => ({ type: ErrorTypes.NETWORK_ERROR, details: ErrorDetails.MANIFEST_LOAD_ERROR, fatal: true, url, ...over }) as unknown as ErrorData;
  const status = (code: number) => failure({ response: { code, text: "", url } });
  // hls.js mette una playlist illeggibile fra gli errori di rete, con un 200.
  const unreadable = failure({ details: ErrorDetails.MANIFEST_PARSING_ERROR, response: { code: 200, text: "", url } });
  const empty = failure({ details: ErrorDetails.LEVEL_EMPTY_ERROR, response: { code: 200, text: "", url } });

  check("una playlist illeggibile non si riprova da sola", errors.describeFailure(unreadable).transient === false);
  const off = [status(404), status(410), unreadable, empty].map((e) => errors.describeFailure(e, true));
  check("canale spento: una frase sola, comunque risponda il server", new Set(off.map((f) => f.message)).size === 1 && off.every((f) => !f.transient && f.retry === true), off[0].message);
  const denied = [401, 403, 456, 458, 884].map((code) => errors.describeFailure(status(code), true));
  check("canale rifiutato: lo stesso per ogni 4xx, e per i numeri che non esistono", new Set(denied.map((f) => f.message)).size === 1 && denied.every((f) => !f.transient && f.retry === true) && denied[0].message !== off[0].message, denied[0].message);
  check("un 500 è un inciampo del server, anche in diretta", errors.describeFailure(status(502), true).transient === true);
  check("un film non è un canale: lo stesso 404 dice altro", errors.describeFailure(status(404)).message !== off[0].message);

  const mkv = "https://tv.esempio.test/movie/mario/segreto-1/501.mkv";
  const closed = errors.describeMediaError({ code: 4 }, mkv, true);
  check("un file che non si apre dice il suo formato", closed.message.includes(".mkv") && closed.retry === true && !closed.transient, closed.message);
  check("di un flusso il formato non si inventa", !errors.describeMediaError({ code: 4 }, url, false).message.includes("m3u8"));
  check("una connessione caduta si riprova da sola", errors.describeMediaError({ code: 2 }, mkv, true).transient === true);
  check("un pezzo rovinato no", errors.describeMediaError({ code: 3 }, mkv, true).transient === false);

  const throughBridge = (address: string) => `https://ponte.esempio.test/?key=segreto-2&pass=${encodeURIComponent(address)}`;
  const everything = [url, throughBridge(url)].flatMap((address) =>
    [0, 200, 401, 404, 418, 500].flatMap((code) => {
      const refused = failure({ url: address, response: { code, text: "", url: address } });
      return [errors.describeFailure(refused), errors.describeFailure(refused, true)];
    }),
  );
  everything.push(
    ...[mkv, throughBridge(mkv)].flatMap((address) => [1, 2, 3, 4].map((code) => errors.describeMediaError({ code }, address, true))),
    errors.describeUnreadable(),
    errors.describeLiveEnd(),
  );
  check("nessun messaggio mostra le credenziali, nemmeno passando dal ponte", everything.every((f) => !/mario|segreto/.test(f.message + f.hint)));
  check("il formato si riconosce anche lì", errors.describeMediaError({ code: 4 }, throughBridge(mkv), true).message.includes(".mkv"));

  check("silenzio: nessuna risposta, con la rete accesa", errors.isSilence(status(0)) && !errors.isSilence(status(404)));
  const asked: (RequestInit | undefined)[] = [];
  (globalThis as any).fetch = async (_: string, init?: RequestInit) => (asked.push(init), new Response(null));
  check("il server c'è, anche se non si lascia leggere", (await errors.serverAnswers(url)) && asked[0]?.mode === "no-cors");
  (globalThis as any).fetch = async () => Promise.reject(new TypeError("Failed to fetch"));
  check("il server non c'è", !(await errors.serverAnswers(url)));

  Object.defineProperty(globalThis.navigator, "onLine", { value: false, configurable: true });
  const offline = [errors.describeFailure(status(0)), errors.describeMediaError({ code: 4 }, mkv, true)];
  check("senza rete si dice quello, e si aspetta", offline[0].message === offline[1].message && offline.every((f) => f.transient) && !errors.isSilence(status(0)));
  Object.defineProperty(globalThis.navigator, "onLine", { value: true, configurable: true });
}

console.log("— Da dove si riprende");
{
  const [first, second] = ["S1 · E1", "S1 · E2"];
  history.saveProgress("serie", 1200, 3000, first);
  check("la puntata riprende dal suo minuto", history.getResumePosition("serie", first) === 1200);
  check("quella dopo comincia dall'inizio", history.getResumePosition("serie", second) === 0);
  history.markWatched("serie", first);
  history.saveProgress("serie", 40, 2900, second);
  const entry = history.getPlaybackHistory().serie;
  check("finire una puntata non segna finita la successiva", entry.status === "in_progress" && entry.part === second && entry.durationSec === 2900, JSON.stringify(entry));

  // Voci scritte quando la puntata non si salvava.
  history.saveProgress("vecchia", 600, 3000);
  check("una voce di prima vale per la puntata in corso", history.getResumePosition("vecchia", second) === 600);
  history.markWatched("vecchia");
  check("ma non se diceva «finita»", history.getResumePosition("vecchia", second) === 0);
  history.saveProgress("film", 900, 7000);
  check("un film resta com'era", history.getResumePosition("film") === 900);

  const show = { id: "serie", title: "Dark", kind: "serie", year: 2017, status: "In visione", runtime: 50, episodes: 26, seen: 0, seasons: 3, seasonEpisodes: [10, 8, 8], links: [], added: "2026-01-10" } as unknown as Item;
  const card = (id: string, part?: string) => continueWatching([{ ...show, id }], { [id]: { contentId: id, positionSec: 1200, durationSec: 3000, status: "in_progress", updatedAt: Date.now(), part } })[0];
  check("«Continua a guardare» nomina la puntata lasciata a metà", card("a", "S2 · E4").label === "S2 · E4");
  check("e senza saperla, la prossima del registro", card("b").label === "S1 · E1");

  const at = (source?: { searchSeason?: number; searchEpisode?: number }) => Object.values(chosenPosition({ ...show, watched: [{ season: 1, episode: 1, date: "x" }] } as Item, source)).join();
  check("la puntata da cercare: quella scelta, o la prossima", at({ searchSeason: 2, searchEpisode: 4 }) === "2,4" && at() === "1,2", at());
}

console.log(failures === 0 ? "\nTutti i controlli passati." : `\n${failures} controlli falliti.`);
process.exit(failures === 0 ? 0 : 1);
