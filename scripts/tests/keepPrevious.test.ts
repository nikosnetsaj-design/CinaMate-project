/**
 * I file della versione che si sta per sostituire. Il passo gira solo quando si
 * pubblica, cioè quando accorgersi di un errore è tardi: qui c'è un sito finto con
 * la sua catena di file, e una build nuova da pubblicarci sopra.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
}

const FONT = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0xff, 0xfe, 0x80, 0x0a]);
const ONLINE: Record<string, string | Buffer> = {
  "": '<script type="module" src="/progetto/assets/index-La5MsBLC.js"></script><link href="/progetto/assets/index-aaaa_-11.css">',
  "assets/index-La5MsBLC.js": 'const d=["assets/Library-umAwwJki.js","assets/hls-CCCCCCCC.js"];import("./Library-umAwwJki.js")',
  "assets/index-aaaa_-11.css": "@font-face{src:url(/progetto/assets/instrument-sans-latin-wght-normal-Dk3f_2aB.woff2)}",
  "assets/Library-umAwwJki.js": 'import{a as b}from"./icons-BBBBBBBB.js";import"./sparito-DDDDDDDD.js"',
  "assets/icons-BBBBBBBB.js": "export const a=1",
  "assets/hls-CCCCCCCC.js": "non deve servire: nella build nuova c'è già",
  "assets/instrument-sans-latin-wght-normal-Dk3f_2aB.woff2": FONT,
  "assets/Library-EEEEEEEE.js": "due versioni fa",
};

const asked: string[] = [];
const server = createServer((req, res) => {
  const path = (req.url ?? "").replace("/progetto/", "");
  asked.push(path);
  const body = ONLINE[path];
  // Un file che manca, su GitHub Pages, è una pagina intera con un 404 davanti.
  res.writeHead(body === undefined ? 404 : 200).end(body ?? ONLINE[""]);
});
await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/progetto/`;

const dist = mkdtempSync(join(tmpdir(), "cinemate-dist-"));
mkdirSync(join(dist, "assets"));
writeFileSync(join(dist, "index.html"), "la versione nuova");
writeFileSync(join(dist, "assets", "hls-CCCCCCCC.js"), "uguale nelle due");

const script = fileURLToPath(new URL("../keep-previous.mjs", import.meta.url));
const run = () =>
  new Promise<{ code: number | null; text: string }>((done) => {
    const child = spawn(process.execPath, [script, site, dist]);
    let text = "";
    child.stdout.on("data", (chunk: Buffer) => (text += chunk.toString()));
    child.on("close", (code) => done({ code, text }));
  });
const files = () => readdirSync(join(dist, "assets")).sort().join(" ");

const first = await run();
const all = "Library-umAwwJki.js hls-CCCCCCCC.js icons-BBBBBBBB.js index-La5MsBLC.js index-aaaa_-11.css instrument-sans-latin-wght-normal-Dk3f_2aB.woff2";
check("restano tutti, anche quelli che si caricano dopo", first.code === 0 && files() === all, files());
check("due versioni fa non resta niente", !asked.includes("assets/Library-EEEEEEEE.js"));
check("un carattere non si rovina per strada", readFileSync(join(dist, "assets", "instrument-sans-latin-wght-normal-Dk3f_2aB.woff2")).equals(FONT));
check("la build nuova non si tocca", readFileSync(join(dist, "index.html"), "utf8") === "la versione nuova" && readFileSync(join(dist, "assets", "hls-CCCCCCCC.js"), "utf8") === "uguale nelle due");

server.closeAllConnections();
await new Promise((closed) => server.close(closed));
const off = await run();
check("con il sito spento si pubblica lo stesso", off.code === 0 && files() === all, off.text.trim());

rmSync(dist, { recursive: true });
console.log(failures === 0 ? "\nTutto a posto." : `\n${failures} prove fallite.`);
process.exit(failures === 0 ? 0 : 1);
