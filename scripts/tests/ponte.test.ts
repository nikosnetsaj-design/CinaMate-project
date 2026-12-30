/**
 * Il ponte (`ponte/worker.js`), contro un server finto che parla solo http.
 *
 * È il codice che si copia dalle Impostazioni e si incolla su Cloudflare: un
 * errore qui lo si scopre su un account altrui, con un film che non parte. Gira
 * in Node con un sostituto dei soli pezzi che Cloudflare aggiunge al web.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";

(globalThis as any).IdentityTransformStream = TransformStream;
(globalThis as any).FixedLengthStream = class extends TransformStream {
  constructor(_length: number) {
    super();
  }
};

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const { default: bridge } = await import("../../ponte/worker.js" as string);
const { BRIDGE_DEPLOY_URL, BRIDGE_HEADER, bridgeCode, readerAddress, readerTemplateFor } = await import("../../src/lib/pageReader.ts");

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
}

const film = Buffer.from(Array.from({ length: 200_000 }, (_, i) => (i * 7) % 256));
const received: IncomingMessage[] = [];
/** Le connessioni ancora aperte: chi smette di guardare deve liberarle. */
let open = 0;

const server = createServer((req, res) => {
  received.push(req);
  const { pathname } = new URL(req.url ?? "/", "http://server");
  const answer = ROUTES[pathname];
  if (answer) answer(req, res);
  else res.writeHead(404).end("non c'è");
});
const ROUTES: Record<string, (req: IncomingMessage, res: ServerResponse) => void> = {
  "/player_api.php": (_, res) => res.writeHead(200, { "content-type": "application/json" }).end('{"user_info":{"auth":1}}'),
  "/film.mp4": (req, res) => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    const start = Number(range?.[1] ?? 0);
    const end = range?.[2] ? Number(range[2]) : film.length - 1;
    res.writeHead(range ? 206 : 200, {
      // Come molti pannelli: un film senza dire che è un film.
      "content-type": "application/octet-stream",
      "accept-ranges": "bytes",
      "content-length": end - start + 1,
      ...(range && { "content-range": `bytes ${start}-${end}/${film.length}` }),
    });
    res.end(film.subarray(start, end + 1));
  },
  "/lista.m3u8": (_, res) =>
    res
      .writeHead(200, { "content-type": "application/x-mpegURL" })
      .end('#EXTM3U\r\n#EXT-X-KEY:METHOD=AES-128,URI="chiave.bin"\r\n#EXTINF:2,\r\nhls/uno.ts?t=1\r\n#EXTINF:2,\r\nhttp://altrove.test/due.ts\r\n'),
  "/diretta.m3u8": (_, res) => res.writeHead(302, { location: `${byNumber}/gettone/abc` }).end(),
  "/gettone/abc": (_, res) => res.writeHead(200, { "content-type": "application/octet-stream" }).end("#EXTM3U\nuno.ts\n"),
  "/giro": (_, res) => res.writeHead(302, { location: "/giro" }).end(),
  "/fuga": (_, res) => res.writeHead(302, { location: "file:///etc/passwd" }).end(),
  "/vietato": (_, res) => res.writeHead(403).end("no"),
  "/inventato": (_, res) => res.writeHead(884).end("no"),
  "/spento": (_, res) => res.writeHead(522).end(),
  "/infinito.ts": (_, res) => {
    open++;
    res.on("close", () => open--);
    res.writeHead(200, { "content-type": "video/mp2t" });
    const drip = setInterval(() => res.write(film.subarray(0, 1880)), 5);
    res.on("close", () => clearInterval(drip));
  },
};
await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
const { port } = server.address() as AddressInfo;
/** Con un nome il ponte usa `fetch`, con un numero parla da sé: si provano tutte e due. */
const byName = `http://localhost:${port}`;
const byNumber = `http://127.0.0.1:${port}`;

const HOME = "https://ponte.test/";
const at = (target: string, secret = "parola") => `${HOME}?key=${secret}&pass=${encodeURIComponent(target)}`;
const ask = (url: string, init: RequestInit = {}, env: Record<string, string> = { SEGRETO: "parola" }): Promise<Response> =>
  bridge.fetch(new Request(url, init), env);
const bytes = async (response: Response) => Buffer.from(await response.arrayBuffer());

console.log("— Chi può passare");
{
  const wrong = await ask(at(`${byName}/player_api.php`, "altra"));
  check("la parola sbagliata è un no, e CineMate lo capisce", wrong.status === 403 && wrong.headers.get(BRIDGE_HEADER) === "parola" && wrong.headers.get("access-control-allow-origin") === "*");
  check("un ponte senza parola non fa passare nessuno", (await ask(`${HOME}?pass=x`, {}, {})).status === 403 && (await ask(`${HOME}?key=&pass=x`, {}, { SEGRETO: "" })).status === 403);
  check("solo lettura", (await ask(at(byName), { method: "POST" })).status === 405);
  const preflight = await ask(at(byName), { method: "OPTIONS" });
  check("il permesso di chiedere un pezzo", preflight.status === 204 && preflight.headers.get("access-control-allow-headers") === "range");
  const bad = await Promise.all(["", "pippo", "ftp://a.b/c", "file:///etc/passwd"].map(async (u) => (await ask(at(u))).status));
  check("solo indirizzi http e https", bad.every((s) => s === 400), bad.join(" "));
  check("non porta a se stesso", (await ask(at(`${HOME}?key=parola&pass=x`))).status === 400);
  check("finora il server non ha visto nessuno", received.length === 0);
}

for (const [how, base] of [["per nome", byName], ["per numero", byNumber]]) {
  console.log(`— Un server chiamato ${how}`);
  const login = await ask(at(`${base}/player_api.php?username=mario&password=p%26ss`), { headers: { "user-agent": "Prova/1", "accept-language": "it" } });
  check("l'accesso arriva intero", login.headers.get(BRIDGE_HEADER) === "ok" && (await login.text()) === '{"user_info":{"auth":1}}');
  const seen = received.at(-1);
  check("il server vede l'indirizzo giusto e il browser di chi guarda", seen?.url === "/player_api.php?username=mario&password=p%26ss" && seen.headers["user-agent"] === "Prova/1" && seen.headers.host === new URL(base).host, `${seen?.url} ${seen?.headers.host}`);

  const whole = await ask(at(`${base}/film.mp4`));
  check("un film intero, con il tipo che il server non dice", whole.status === 200 && whole.headers.get("content-type") === "video/mp4" && whole.headers.get("content-length") === String(film.length) && film.equals(await bytes(whole)));
  const piece = await ask(at(`${base}/film.mp4`), { headers: { range: "bytes=1000-1999" } });
  check("un pezzo solo, per saltare avanti", piece.status === 206 && piece.headers.get("content-range") === `bytes 1000-1999/${film.length}` && film.subarray(1000, 2000).equals(await bytes(piece)));

  const list = await ask(at(`${base}/lista.m3u8`));
  const lines = (await list.text()).split("\n");
  check("una playlist fa tornare tutto dal ponte", lines[1] === `#EXT-X-KEY:METHOD=AES-128,URI="${at(`${base}/chiave.bin`)}"` && lines[3] === at(`${base}/hls/uno.ts?t=1`) && lines[5] === at("http://altrove.test/due.ts"), lines.join(" | "));
  const moved = await ask(at(`${base}/diretta.m3u8`));
  check("un rimando a un numero, senza estensione, resta una playlist", moved.headers.get("content-type") === "application/vnd.apple.mpegurl" && (await moved.text()).split("\n")[1] === at(`${byNumber}/gettone/uno.ts`));

  const refusals = await Promise.all(["/vietato", "/manca", "/inventato"].map((path) => ask(at(`${base}${path}`))));
  const said = refusals.map((r) => `${r.status} ${r.headers.get(BRIDGE_HEADER)}`).join(", ");
  check("un no del server resta un no, anche con un numero che non esiste", said === "403 ok, 404 ok, 403 ok", said);
  const lost = await Promise.all(["/giro", "/fuga", "/spento"].map((path) => ask(at(`${base}${path}`))));
  check("giri a vuoto, rimandi strani e server spenti: non risponde", lost.every((r) => r.status === 502 && r.headers.get(BRIDGE_HEADER) === "muto"), lost.map((r) => r.status).join(" "));

  const endless = await ask(at(`${base}/infinito.ts`));
  const reader = endless.body!.getReader();
  await reader.read();
  const during = open;
  await reader.cancel();
  await new Promise((r) => setTimeout(r, 150));
  check("chi chiude libera il server", during === 1 && open === 0, `${during} aperte, poi ${open}`);
}
{
  const closed = await Promise.all(["http://localhost:9/x", "http://127.0.0.1:9/x"].map((u) => ask(at(u))));
  check("una porta chiusa: non risponde", closed.every((r) => r.status === 502 && r.headers.get(BRIDGE_HEADER) === "muto"));
}

console.log("— Il codice da incollare");
{
  const source = readFileSync(new URL("../../ponte/worker.js", import.meta.url), "utf8");
  check("il posto della parola segreta è uno solo", source.split('const SEGRETO = "";').length === 2);
  const code = bridgeCode(source, "abc123");
  check("la parola ci finisce dentro, e nient'altro cambia", code.includes('const SEGRETO = "abc123";') && code.length === source.length + 6);
  const template = readerTemplateFor("https://ponte.test", "parola") ?? "";
  const before = `${HOME}?k=parola&u=${encodeURIComponent(`${byName}/player_api.php`)}`;
  check("un indirizzo salvato con i nomi di prima funziona ancora", (await ask(before)).headers.get(BRIDGE_HEADER) === "ok");
  // I nomi che Cloudflare copre nei suoi registri: sono un elenco suo, «contiene» una di queste parole.
  const names = [...new URL(template).searchParams.keys()];
  check("i registri di Cloudflare non vedono né la parola né l'abbonamento", names.length === 2 && names.every((n) => /auth|jwt|key|pass|pwd|secret|token/.test(n)), names.join(" "));
  check("l'indirizzo che CineMate costruisce è quello che il ponte capisce", (await ask(readerAddress(template, `${byName}/player_api.php`) ?? "")).headers.get(BRIDGE_HEADER) === "ok", template);
}

console.log("— Il pulsante di Cloudflare");
{
  const folder = new URL("../../ponte/", import.meta.url);
  const config = JSON.parse(readFileSync(new URL("wrangler.jsonc", folder), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  check("installa questo programma, senza registri", config.main === "worker.js" && config.observability.enabled === false);
  const asked = readFileSync(new URL(".dev.vars.example", folder), "utf8");
  // Un valore già scritto finirebbe uguale su tutti i ponti, e questo progetto è pubblico.
  check("chiede la parola segreta e non ne propone una", asked.trim() === "SEGRETO=");
  const described = JSON.parse(readFileSync(new URL("package.json", folder), "utf8")).cloudflare.bindings;
  check("e dice dove trovarla", Object.keys(described).join() === "SEGRETO");
  check("il pulsante punta a questa cartella", BRIDGE_DEPLOY_URL.endsWith("/ponte") && BRIDGE_DEPLOY_URL.startsWith("https://deploy.workers.cloudflare.com/?url=https://github.com/"));
}

server.closeAllConnections();
server.close();
console.log(failures === 0 ? "\nTutto a posto." : `\n${failures} prove fallite.`);
process.exit(failures === 0 ? 0 : 1);
