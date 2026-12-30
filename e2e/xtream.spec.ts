import { expect, test, type BrowserContext, type Download, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Xtream da cima a fondo, contro un server finto che nasce e muore con la prova.
 * Due volte: con un server che la pagina può chiamare, e con uno che parla solo
 * `http` visto da una pagina `https`, com'è quella pubblicata.
 *
 * Il video è un monoscopio in VP9 e Opus, che legge anche un Chromium senza i
 * codec a pagamento. Lo stesso file fa da film e, a pezzi, da canale:
 *
 *   ffmpeg -f lavfi -i testsrc=size=160x90:rate=5:duration=12 \
 *     -f lavfi -i sine=frequency=330:sample_rate=48000:duration=12 \
 *     -c:v libvpx-vp9 -crf 50 -b:v 0 -g 10 -keyint_min 10 -pix_fmt yuv420p -c:a libopus -b:a 8k -ac 1 \
 *     -f hls -hls_time 2 -hls_playlist_type vod -hls_segment_type fmp4 -hls_flags single_file \
 *     -hls_fmp4_init_filename prova.mp4 -hls_segment_filename prova.mp4 prova.m3u8
 */
const video = readFileSync(new URL("./media/prova.mp4", import.meta.url));
const playlist = readFileSync(new URL("./media/prova.m3u8", import.meta.url), "utf8");
/** Senza una fine dichiarata è una diretta. */
const livePlaylist = playlist.replace("#EXT-X-PLAYLIST-TYPE:VOD\n", "").replace("#EXT-X-ENDLIST", "");

const USER = "prova";
const PASSWORD = "segreta-1";

function answer(action: string | null): unknown {
  switch (action) {
    case null:
      return { user_info: { auth: 1, status: "Active", exp_date: null, active_cons: "0", max_connections: "1", allowed_output_formats: ["m3u8"] }, server_info: {} };
    case "get_live_categories":
      return [{ category_id: "1", category_name: "Generalisti" }];
    case "get_live_streams":
      return [
        { stream_id: 101, name: "Canale Uno", category_id: "1" },
        { stream_id: 102, name: "Canale spento", category_id: "1" },
      ];
    case "get_vod_streams":
      return [
        { stream_id: 500, name: "IT - Il Padrino - Parte II (1974)", container_extension: "mp4", category_id: "2" },
        { stream_id: 501, name: "IT - Il Padrino (1972) FHD", container_extension: "mp4", category_id: "2" },
      ];
    default:
      return [];
  }
}

/** Un elenco vero è grande, e a scriverlo sul disco ci vuole tempo. */
const FILLER = 20_000;

const playlistFile = (origin: string) => `#EXTM3U
#EXTINF:-1 tvg-id="" tvg-name="Canale Uno" tvg-logo="" group-title="Generalisti",Canale Uno
${origin}/live/${USER}/${PASSWORD}/101.ts
#EXTINF:-1 tvg-id="" tvg-name="Canale spento" tvg-logo="" group-title="Generalisti",Canale spento
${origin}/live/${USER}/${PASSWORD}/102.ts
#EXTINF:-1 tvg-id="" tvg-name="IT - Il Padrino (1972) FHD" tvg-logo="" group-title="Film",IT - Il Padrino (1972) FHD
${origin}/movie/${USER}/${PASSWORD}/501.mp4
${Array.from({ length: FILLER }, (_, i) => `#EXTINF:-1 tvg-logo="" group-title="Film",Riempitivo ${i}\n${origin}/movie/${USER}/${PASSWORD}/${1000 + i}.mp4`).join("\n")}
`;

function xtreamServer(): Server {
  return createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://server");
    const send = (status: number, type: string, body: string | Buffer, headers = {}) =>
      res.writeHead(status, { "access-control-allow-origin": "*", "content-type": type, ...headers }).end(body);

    if (url.pathname === "/player_api.php") {
      const known = url.searchParams.get("username") === USER && url.searchParams.get("password") === PASSWORD;
      return send(200, "application/json", JSON.stringify(known ? answer(url.searchParams.get("action")) : { user_info: { auth: 0 } }));
    }
    // Il file della playlist: gli indirizzi sono quelli con cui lo si è chiamato.
    if (url.pathname === "/get.php") {
      return send(200, "audio/x-mpegurl", playlistFile(`http://${req.headers.host}`), { "content-disposition": 'attachment; filename="tv_channels_prova_plus.m3u"' });
    }
    const mine = `${USER}/${PASSWORD}`;
    if (url.pathname === `/live/${mine}/101.m3u8`) return send(200, "application/vnd.apple.mpegurl", livePlaylist);
    if (url.pathname !== `/movie/${mine}/501.mp4` && url.pathname !== `/live/${mine}/prova.mp4`) return send(404, "text/plain", "");
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (!range) return send(200, "video/mp4", video, { "accept-ranges": "bytes" });
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : video.length - 1, video.length - 1);
    return send(206, "video/mp4", video.subarray(start, end + 1), { "content-range": `bytes ${start}-${end}/${video.length}` });
  });
}

let server: Server;
let address: string;

test.beforeAll(async () => {
  server = xtreamServer();
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

/** Il video scorre davvero: conta i secondi mostrati, non il punto in cui si trova. */
async function expectPlaying(page: Page, path: string) {
  const seconds = () =>
    page.locator("video").evaluate((v: HTMLVideoElement) => {
      let total = 0;
      for (let i = 0; i < v.played.length; i++) total += v.played.end(i) - v.played.start(i);
      return total;
    });
  await expect.poll(seconds, { timeout: 20_000 }).toBeGreaterThan(0.5);
  if (path) expect(await page.locator("video").evaluate((v: HTMLVideoElement) => v.currentSrc)).toContain(path);
}

async function openXtreamSettings(page: Page) {
  await page.getByRole("button", { name: "Impostazioni" }).first().click();
  await page.getByRole("button", { name: /^Xtream/ }).click();
}

/** Una libreria con un film solo, e nessun indirizzo da cui guardarlo. */
async function startWithOneFilm(page: Page, home: string) {
  await page.goto(home);
  await page.getByRole("button", { name: "Guardo da solo" }).click();
  await page.getByRole("button", { name: "Aggiungi titolo" }).first().click();
  await page.getByRole("button", { name: "Aggiungilo a mano" }).click();
  await page.getByPlaceholder("Titolo").fill("Il padrino");
  await page.getByLabel("Anno").fill("1972");
  await page.getByRole("button", { name: "Aggiungi alla libreria" }).click();
}

async function watchTheFilm(page: Page) {
  await page.getByRole("button", { name: /Apri dettagli di Il padrino/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Guarda", exact: true }).click();
}

test("collegare Xtream, un canale, un film della libreria, scollegare", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await startWithOneFilm(page, "/");
  const channels = page.getByRole("link", { name: "Canali" });
  await expect(channels).toHaveCount(0);

  // Con la password sbagliata si resta qui, e si capisce perché.
  await openXtreamSettings(page);
  await page.getByLabel("Indirizzo del server").fill(address);
  await page.getByLabel("Utente").fill(USER);
  await page.getByLabel("Password", { exact: true }).fill("un'altra");
  await page.getByRole("button", { name: "Collega", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Utente o password");

  // Con quella giusta si arriva ai canali.
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Collega", exact: true }).click();
  await expect(page).toHaveURL(/\/canali$/);
  await expect(page.getByText("2 canali")).toBeVisible();
  await page.getByRole("button", { name: "Canale Uno Generalisti" }).click();
  await expectPlaying(page, "");
  await page.getByRole("button", { name: "Canale spento Generalisti" }).click();
  await expect(page.getByText("Questo canale adesso non trasmette.")).toBeVisible({ timeout: 15_000 });

  // «Guarda» sul film della libreria lo trova nell'elenco, e non prende il seguito.
  await page.goto("/libreria");
  await watchTheFilm(page);
  await expectPlaying(page, `/movie/${USER}/${PASSWORD}/501.mp4`);

  // Il backup si condivide: l'account non c'è.
  await page.goto("/libreria");
  await page.getByRole("button", { name: "Impostazioni" }).first().click();
  await page.getByRole("button", { name: /^Dati e backup/ }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Esporta la libreria/ }).click()]);
  const backup = readFileSync(await download.path(), "utf8");
  expect(backup).toContain("Il padrino");
  expect(backup).not.toContain(PASSWORD);
  expect(backup).not.toContain(new URL(address).host);

  // Scollegare porta via le credenziali e la voce del menu.
  await page.goto("/canali");
  await page.getByRole("button", { name: "Impostazioni Xtream" }).click();
  await page.getByRole("button", { name: "Scollega l'account" }).click();
  await page.getByRole("button", { name: "Scollega", exact: true }).click();
  await expect(page.getByLabel("Indirizzo del server")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(PASSWORD);
  await page.keyboard.press("Escape");
  await expect(channels).toHaveCount(0);

  expect(errors).toEqual([]);
});

const SECURE_HOME = "https://cinemate.test";
const BRIDGE = "https://cinemate-ponte.prova.workers.dev";

/** La stessa app, ma da un indirizzo `https`: i divieti delle pagine sicure valgono. */
async function serveOverHttps(context: BrowserContext, baseURL: string) {
  await context.route(`${SECURE_HOME}/**`, async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(SECURE_HOME, baseURL) });
    await route.fulfill({ response });
  });
}

/** Il ponte vero, quello che si mette su Cloudflare, al suo indirizzo. */
async function serveBridge(context: BrowserContext, secret: string) {
  // I socket esistono solo là, e servono per i server chiamati per numero.
  const source = readFileSync(new URL("../ponte/worker.js", import.meta.url), "utf8").replace(/^import .*cloudflare:sockets.*$/m, "");
  const { default: bridge } = await import(`data:text/javascript,${encodeURIComponent(source)}`);
  await context.route(`${BRIDGE}/**`, async (route) => {
    const asked = route.request();
    const answer: Response = await bridge.fetch(new Request(asked.url(), { method: asked.method(), headers: asked.headers() }), { SEGRETO: secret });
    await route.fulfill({ status: answer.status, headers: Object.fromEntries(answer.headers), body: Buffer.from(await answer.arrayBuffer()) });
  });
}

test("da una pagina https, un server che parla solo http: prima il file, poi il ponte", async ({ page, context, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const plain = address.replace("127.0.0.1", "localhost");
  await serveOverHttps(context, baseURL!);
  await startWithOneFilm(page, SECURE_HOME);

  // Il browser non lo lascia chiamare: si dice perché, e quali strade restano.
  await openXtreamSettings(page);
  await page.getByLabel("Indirizzo del server").fill(plain);
  await page.getByLabel("Utente").fill(USER);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Collega", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("non risponde con una connessione sicura", { timeout: 20_000 });

  // Prima strada: il file si scarica in una scheda a parte, e da lì in poi c'è tutto.
  // La scheda si chiude da sé: lo scaricamento risulta suo, o della pagina che l'ha aperta.
  const list = new Promise<Download>((done) => {
    page.on("download", done);
    context.on("page", (tab) => tab.on("download", done));
  });
  await page.getByRole("link", { name: "Scarica l'elenco" }).click();
  // Chi va via appena può deve ritrovare tutto: la pagina si ricarica nel momento
  // in cui l'account è salvato, e l'elenco deve esserci già.
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      write.call(this, key, value);
      if (key === "cinemate:xtream:v1") location.reload();
    };
  });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Scegli il file" }).click();
  const reloaded = page.waitForEvent("load");
  await (await chooser).setFiles(await (await list).path());
  await reloaded;
  await page.goto(`${SECURE_HOME}/canali`);
  await expect(page.getByText("2 canali")).toBeVisible();
  await page.getByRole("button", { name: "Canale Uno Generalisti" }).click();
  await expect(page.getByText("il video si apre fuori da CineMate")).toBeVisible();

  // Il film della libreria è nel file, e parte in una scheda sua.
  await page.goto(`${SECURE_HOME}/libreria`);
  await watchTheFilm(page);
  const tab = context.waitForEvent("page");
  await page.getByRole("link", { name: "Guarda nel browser" }).click();
  await expectPlaying(await tab, `/movie/${USER}/${PASSWORD}/501.mp4`);
  await (await tab).close();

  // Seconda strada: con il ponte partono dentro la pagina.
  await page.goto(`${SECURE_HOME}/canali`);
  await page.getByRole("button", { name: "Impostazioni Xtream" }).click();
  await page.getByRole("button", { name: "Come si prepara" }).click();
  const secret = await page.getByText(/^[0-9a-f]{18}$/).innerText();
  await serveBridge(context, secret);
  await page.getByLabel("L'indirizzo che ti ha dato Cloudflare").fill(BRIDGE);
  await page.getByRole("button", { name: "Collega con il ponte" }).click();
  await expect(page.getByText("Ponte collegato: i video partono qui.")).toBeVisible();
  await page.getByRole("button", { name: "Canale Uno Generalisti" }).click();
  await expectPlaying(page, "");
  await page.goto(`${SECURE_HOME}/libreria`);
  await watchTheFilm(page);
  await expectPlaying(page, `${BRIDGE}/?key=${secret}`);

  expect(errors).toEqual([]);
});
