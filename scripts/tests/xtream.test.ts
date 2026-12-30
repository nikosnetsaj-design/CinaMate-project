import "fake-indexeddb/auto";

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const x = await import("../../src/lib/xtream.ts");
const m = await import("../../src/lib/xtreamMatch.ts");
const catalog = await import("../../src/lib/xtreamCatalog.ts");
const { findOnXtream } = await import("../../src/player/findOnXtream.ts");
const { resolvePlayable } = await import("../../src/player/resolveSource.ts");
const { buildPlayerCatalog } = await import("../../src/player/fromLibrary.ts");
const { useXtream } = await import("../../src/store/useXtream.ts");
const { useSettings } = await import("../../src/store/useSettings.ts");
const { BRIDGE_HEADER } = await import("../../src/lib/pageReader.ts");

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failures++;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Il motivo per cui una promessa è fallita, o «riuscita». */
async function reason(work: Promise<unknown>): Promise<string> {
  try {
    await work;
    return "riuscita";
  } catch (error) {
    return error instanceof x.XtreamError ? error.failure : `altro: ${String(error)}`;
  }
}

const SERVER = "https://tv.esempio.test:8443";
const account = (over = {}) => ({ id: "a1", server: SERVER, username: "mario", password: "segreto-1", via: "diretto" as const, ...over });

/** Un finto server: riceve l'azione e risponde. Registra ogni indirizzo chiamato. */
let calls: string[] = [];
type Reply = unknown | { status: number; body: string; headers?: Record<string, string> } | (() => never);
function serve(handler: (url: URL, init?: RequestInit) => Reply) {
  calls = [];
  (globalThis as any).fetch = async (input: string, init?: RequestInit) => {
    calls.push(String(input));
    const answer = await handler(new URL(String(input)), init);
    if (typeof answer === "function") return (answer as () => never)();
    const raw = answer as { status?: number; body?: string; headers?: Record<string, string> };
    if (raw && typeof raw === "object" && typeof raw.body === "string") {
      // Dalla rete può arrivare un numero che `new Response` non accetta.
      if ((raw.status ?? 200) > 599) return Object.defineProperty(new Response(raw.body), "status", { value: raw.status });
      return new Response(raw.body, { status: raw.status, headers: raw.headers });
    }
    return new Response(JSON.stringify(answer), { status: 200 });
  };
}
const refuse = () => {
  throw new TypeError("Failed to fetch");
};

console.log("— L'indirizzo");
{
  const link = x.parseXtreamAddress("http://tv.esempio.test:8080/get.php?username=mario&password=pass%40word&type=m3u_plus&output=ts");
  check("il link della playlist contiene già tutto", link?.username === "mario" && link.password === "pass@word" && link.port === "8080" && link.path === "", JSON.stringify(link));
  const bare = x.parseXtreamAddress(" tv.esempio.test:8080/ ");
  check("un indirizzo senza protocollo si legge", bare?.scheme === null && bare.host === "tv.esempio.test" && bare.port === "8080");
  const sub = x.parseXtreamAddress("https://esempio.test/xtream/player_api.php");
  check("il percorso prima di player_api.php resta", sub?.path === "/xtream", JSON.stringify(sub));
  check("la porta 80 scritta a mano non si perde", x.parseXtreamAddress("http://esempio.test:80")?.port === "80");
  check("ftp, spazi e vuoto non sono indirizzi", [x.parseXtreamAddress("ftp://a.b"), x.parseXtreamAddress("due parole"), x.parseXtreamAddress("")].every((v) => v === null));

  const http = x.parseXtreamAddress("http://tv.esempio.test:8080")!;
  check("da una pagina https si prova solo https", same(x.serversToTry(http, true, false), ["https://tv.esempio.test:8080", "https://tv.esempio.test"]));
  check("con il lettore http resta, ma per ultimo", same(x.serversToTry(http, true, true), ["https://tv.esempio.test:8080", "https://tv.esempio.test", "http://tv.esempio.test:8080"]));
  check("da una pagina http vale prima quello scritto", x.serversToTry(http, false, false)[0] === "http://tv.esempio.test:8080");
  check("https scritto resta l'unico", same(x.serversToTry(x.parseXtreamAddress("https://tv.esempio.test:8443")!, true, true), ["https://tv.esempio.test:8443"]));
  const spare = x.spareServers(http, true, false);
  check("le porte sicure più comuni sono l'ultima prova", spare.length > 3 && spare.every((s) => /^https:\/\/tv\.esempio\.test:\d+$/.test(s)), spare.join(" "));
  check("ma solo quando servono: pagina https, senza lettore, senza un https già scritto", [x.spareServers(http, false, false), x.spareServers(http, true, true), x.spareServers(x.parseXtreamAddress("https://tv.esempio.test")!, true, false)].every((s) => s.length === 0));
  check("la porta 80 non diventa https:80", !x.serversToTry(x.parseXtreamAddress("tv.esempio.test:80")!, false, false).some((u) => u === "https://tv.esempio.test:80"));

  const playsHere = (server: string, via: "diretto" | "lettore" | "ponte" | "file", securePage = true) => x.canPlayHere({ server, via }, securePage);
  check("un server http non parte in una pagina https", !playsHere("http://a.b", "diretto") && playsHere("http://a.b", "diretto", false) && playsHere("https://a.b", "diretto"));
  check("né leggendo solo gli elenchi, da un lettore o da un file", !playsHere("http://a.b", "lettore") && !playsHere("http://a.b", "file") && playsHere("https://a.b", "file"));
  useSettings.getState().setPageReader("https://ponte.test/?k=1&u={url}");
  check("con un ponte sì", playsHere("http://a.b", "ponte"));
  useSettings.getState().setPageReader("");
  check("se il ponte è stato tolto dalle impostazioni no", !playsHere("http://a.b", "ponte"));

  const file = (address: string, username = "mario", password = "p&s") => x.playlistUrl({ address, username, password });
  check("il link del file dell'elenco", file("tv.esempio.test:8080") === "http://tv.esempio.test:8080/get.php?username=mario&password=p%26s&type=m3u_plus&output=ts", String(file("tv.esempio.test:8080")));
  check("resta com'è scritto, percorso compreso", file("https://tv.esempio.test/xtream/player_api.php")?.startsWith("https://tv.esempio.test/xtream/get.php?") === true);
  check("dal link della playlist prende anche le credenziali", file("http://a.b:80/get.php?username=u&password=p", "", "")?.startsWith("http://a.b:80/get.php?username=u&password=p&") === true);
  check("senza credenziali non c'è un file da scaricare", file("a.b", "", "") === null && file("", "u", "p") === null);

  check("credenziali con caratteri speciali restano dentro il loro pezzo", x.movieUrl(account({ username: "a/b", password: "c?d#e" }), "7", "MP4") === `${SERVER}/movie/a%2Fb/c%3Fd%23e/7.mp4`);
  check("un'estensione strana non entra nell'indirizzo", x.movieUrl(account(), "7", "mp4/../../x").endsWith("/7.mp4"));
}

console.log("— L'accesso");
{
  const ok = { user_info: { auth: "1", status: "Active", exp_date: "1900000000", max_connections: "2", active_cons: "1", allowed_output_formats: ["m3u8", "ts"] }, server_info: {} };
  const profile = x.readProfile(ok);
  check("numeri scritti come stringhe", profile.expiresAt === 1_900_000_000_000 && profile.maxConnections === 2 && profile.activeConnections === 1);
  check("senza scadenza è null, non il 1970", x.readProfile({ user_info: { auth: 1, status: "Active", exp_date: null } }).expiresAt === null);
  const why = (value: unknown) => {
    try {
      x.readProfile(value, 1_800_000_000_000);
      return "entrato";
    } catch (e) {
      return (e as InstanceType<typeof x.XtreamError>).failure;
    }
  };
  check("auth 0 con risposta 200 è un no", why({ user_info: { auth: 0 } }) === "credenziali" && why({ user_info: { auth: "0" } }) === "credenziali");
  check("scaduto si dice scaduto, non password sbagliata", why({ user_info: { auth: 0, status: "Expired", exp_date: "1700000000" } }) === "scaduto" && why({ user_info: { auth: 0, exp_date: "1700000000" } }) === "scaduto");
  check("un orologio sbagliato non chiude un abbonamento attivo", why({ user_info: { auth: 1, status: "Active", exp_date: "1700000000" } }) === "entrato");
  check("sospeso", why({ user_info: { auth: 1, status: "Banned" } }) === "sospeso" && why({ user_info: { auth: 1, status: "Disabled" } }) === "sospeso");
  check("una risposta senza user_info non è Xtream", why([]) === "non-xtream" && why("ciao") === "non-xtream" && why({}) === "non-xtream");

  serve((url) => (url.port === "8443" ? ok : refuse));
  const done = await x.connectXtream({ address: "http://tv.esempio.test:8443", username: " mario ", password: "segreto-1" }, { viaReader: false, securePage: true });
  check("http scritto, https trovato", done.login.server === SERVER && done.login.username === "mario");

  check("ci arriva da solo", done.via === "diretto");

  const input = { address: "http://tv.esempio.test:8080", username: "mario", password: "segreto-1" };
  serve((url) => (url.port === "2096" ? ok : url.port === "8443" ? { status: 200, body: "<html>un altro pannello</html>" } : refuse));
  const aside = await x.connectXtream(input, { viaReader: false, securePage: true });
  check("https su una porta sua si trova", aside.login.server === "https://tv.esempio.test:2096", aside.login.server);
  serve((url) => (url.port === "8080" ? new Promise(() => {}) : url.port === "" ? ok : refuse));
  const waited = performance.now();
  const slow = await x.connectXtream(input, { viaReader: false, securePage: true });
  check("una porta che tace non fa aspettare dieci secondi", slow.login.server === "https://tv.esempio.test" && performance.now() - waited < 5_000, `${Math.round(performance.now() - waited)} ms`);
  serve((url) => (url.port === "8443" ? { status: 200, body: "<html>un altro pannello</html>" } : refuse));
  check("quello che c'è lì accanto non racconta niente dell'abbonamento", (await reason(x.connectXtream(input, { viaReader: false, securePage: true }))) === "solo-http");

  serve(() => refuse);
  check("nessuno risponde in https: parla solo http", (await reason(x.connectXtream(input, { viaReader: false, securePage: true }))) === "solo-http");
  check("lo stesso server da una pagina http è solo spento", (await reason(x.connectXtream(input, { viaReader: false, securePage: false }))) === "non-raggiungibile");
  serve((_, init) => (init?.mode === "no-cors" ? {} : refuse));
  check("vivo ma senza CORS: non si lascia leggere", (await reason(x.connectXtream({ ...input, address: SERVER }, { viaReader: false, securePage: true }))) === "non-leggibile");
  check("la prova di vita non porta le credenziali", calls.filter((c) => !c.includes("player_api.php")).every((c) => !c.includes("mario") && !c.includes("segreto")), calls.join(" "));
  serve(() => ({ status: 200, body: "<html>ciao</html>" }));
  check("una pagina qualunque non è Xtream", (await reason(x.connectXtream({ ...input, address: SERVER }, { viaReader: false }))) === "non-xtream");
  const saidBy = async (status: number) => {
    serve(() => ({ status, body: "no" }));
    return `${status} ${await reason(x.connectXtream({ ...input, address: SERVER }, { viaReader: false }))}`;
  };
  const refusals = [await saidBy(401), await saidBy(403), await saidBy(456), await saidBy(458), await saidBy(884)];
  check("un rifiuto si riconosce, anche con i numeri inventati dai fornitori", refusals.every((r) => r.endsWith(" rifiutato")), refusals.join(", "));
  const others = [await saidBy(400), await saidBy(404), await saidBy(500)];
  check("il resto no: lì può essere sbagliata la porta", others.every((r) => r.endsWith(" non-xtream")), others.join(", "));
  serve(() => ({ user_info: { auth: 0 } }));
  await reason(x.connectXtream(input, { viaReader: false, securePage: true }));
  check("dopo un no alle credenziali non si riprova sulle altre porte", calls.length === 1, `${calls.length} chiamate`);
  check("utente o password mancanti fermano prima della rete", (await reason(x.connectXtream({ address: SERVER, username: "", password: "" }, { viaReader: false }))) === "credenziali");

  serve(() => ok);
  check("il lettore si usa solo se c'è", (await reason(x.connectXtream(input, { viaReader: true, securePage: true }))) === "lettore-mancante" && calls.length === 0);
  useSettings.getState().setPageReader("https://lettore.test/?u={url}");
  await x.connectXtream(input, { viaReader: true, securePage: true });
  check("con il sì, la richiesta passa da lui", calls.length === 1 && calls[0].startsWith("https://lettore.test/?u=https%3A%2F%2Ftv.esempio.test%3A8080%2Fplayer_api.php"), calls[0]);

  // Un ponte risponde anche per il server: lo dice nell'intestazione.
  const bridge = (says: string, value: unknown, status = 200) => ({ status, body: JSON.stringify(value), headers: { [BRIDGE_HEADER]: says } });
  const target = (url: URL) => new URL(url.searchParams.get("u") ?? "http://niente.test");
  const viaReader = { viaReader: true, securePage: true };
  serve(() => ok);
  check("un lettore che non dice altro porta solo gli elenchi", (await x.connectXtream(input, viaReader)).via === "lettore");
  serve((url) => (target(url).protocol === "http:" ? bridge("ok", ok) : bridge("muto", "", 502)));
  const crossed = await x.connectXtream(input, viaReader);
  check("un ponte si riconosce, e arriva al server che parla solo http", crossed.via === "ponte" && crossed.login.server === "http://tv.esempio.test:8080", JSON.stringify(crossed));
  serve(() => bridge("parola", "no", 403));
  check("la parola segreta sbagliata si distingue da un rifiuto del server", (await reason(x.connectXtream(input, viaReader))) === "ponte-chiuso" && calls.length === 1);
  serve(() => bridge("muto", "", 502));
  check("il ponte c'è, il server no", (await reason(x.connectXtream(input, viaReader))) === "non-raggiungibile");
  serve(() => refuse);
  check("non c'è nemmeno il ponte", (await reason(x.connectXtream(input, viaReader))) === "ponte-muto");

  const home = account({ server: "http://tv.esempio.test:8080", via: "ponte" });
  (globalThis as any).location = { protocol: "https:" };
  const carried = x.addressHere(home, x.movieUrl(home, "7", "mp4"));
  check("un film da un server http passa dal ponte", target(new URL(carried)).href === "http://tv.esempio.test:8080/movie/mario/segreto-1/7.mp4", carried);
  const secured = account({ via: "ponte" });
  check("da uno https no: lo può prendere la pagina", x.addressHere(secured, x.movieUrl(secured, "7", "mp4")) === `${SERVER}/movie/mario/segreto-1/7.mp4`);
  check("un canale sì, perché la playlist va letta", x.addressHere(secured, x.channelUrl(secured, "10")).startsWith("https://lettore.test/"));
  check("senza ponte gli indirizzi restano i loro", x.addressHere(account(), x.channelUrl(account(), "10")) === `${SERVER}/live/mario/segreto-1/10.m3u8`);
  delete (globalThis as any).location;
  serve(() => ok);
  await x.connectXtream({ ...input, address: SERVER }, { viaReader: false, securePage: true });
  check("senza il sì non ci passa, anche se è configurato", calls.every((c) => !c.includes("lettore.test")));
  useSettings.getState().setPageReader("");

  let message = "";
  serve(() => refuse);
  try {
    await x.fetchMovies(account());
  } catch (e) {
    message = `${(e as Error).message} ${(e as Error).stack ?? ""}`;
  }
  check("un errore non contiene mai le credenziali", message !== "" && !message.includes("segreto") && !message.includes("mario"));
}

console.log("— Gli elenchi");
{
  const cats = x.readCategories([{ category_id: 5, category_name: "Sport &amp; News" }, { category_id: "9", category_name: "XXX +18" }, { category_name: "senza id" }]);
  check("categorie, con id numerico o stringa", same(cats, [{ id: "5", name: "Sport & News" }, { id: "9", name: "XXX +18" }]), JSON.stringify(cats));
  const channels = x.readChannels(
    [
      { num: 1, stream_id: 10, name: "Rai 1 HD", stream_icon: "https://img.test/rai1.png", category_id: "5", category_ids: [5, 7], is_adult: "0" },
      { stream_id: "11", name: "Notte", stream_icon: "javascript:alert(1)", category_id: 9 },
      { name: "senza id" },
      null,
    ],
    cats,
  );
  check("canali: righe rotte saltate", channels.length === 2 && channels[0].id === "10" && same(channels[0].categories, ["5", "7"]));
  check("un logo che non è un'immagine da un indirizzo si butta", channels[1].logo === "" && channels[0].logo === "https://img.test/rai1.png");
  check("adulto anche solo per il nome della categoria", channels[1].adult && !channels[0].adult);
  check("«2018+» non è una categoria per adulti", !x.looksAdult("Film 2018+") && x.looksAdult("18+") && x.looksAdult("+18") && x.looksAdult("FOR ADULTS") && !x.looksAdult("Adulthood"));
  const asObject = x.readMovies({ "0": { stream_id: 1, name: "Uno", container_extension: "mkv", year: "1999" }, "1": { stream_id: 2, title: "Due", releasedate: "2004-05-01", tmdb: "603" } }, []);
  check("un elenco arrivato come oggetto", asObject.length === 2 && asObject[0].ext === "mkv" && same(asObject[0].years, [1999]) && asObject[1].tmdbId === 603 && same(asObject[1].years, [2004]), JSON.stringify(asObject));

  const byKey = x.readEpisodes({ episodes: { "2": [{ id: "22", episode_num: "1", title: "B", container_extension: "mp4" }], "1": [{ id: 11, episode_num: 2, title: "A2" }, { id: 10, episode_num: 1, season: 1, title: "A1" }] } });
  check("puntate: chiave = stagione, in ordine", same(byKey.map((e) => `${e.season}.${e.episode}:${e.id}`), ["1.1:10", "1.2:11", "2.1:22"]));
  const asArray = x.readEpisodes({ episodes: [[{ id: "s0", episode_num: 1, season: 0 }], [{ id: "s1", episode_num: 1, season: 1 }]] });
  check("puntate arrivate come array", same(asArray.map((e) => e.id), ["s0", "s1"]));
  check("una serie inesistente non ha puntate", x.readEpisodes({ seasons: [], info: { name: null }, episodes: {} }).length === 0 && x.readEpisodes({ info: [], episodes: [] }).length === 0);
  check("una scheda vuota non inventa fatti", same(x.readFacts({ info: [], movie_data: [] }), { tmdbId: null, years: [] }));

  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  check("la guida: Base64 di UTF-8, accenti compresi", x.decodeGuideText(b64("Perché no? Già")) === "Perché no? Già");
  check("la guida già in chiaro resta com'è", x.decodeGuideText("News") === "News" && x.decodeGuideText("Film") === "Film" && x.decodeGuideText("Meteo") === "Meteo");
  const guide = x.readGuide({ epg_listings: [{ title: b64("Dopo"), start_timestamp: "200", stop_timestamp: "300" }, { title: b64("Adesso"), start_timestamp: "100", stop_timestamp: "200" }, { title: b64("Rotto"), start_timestamp: "9", stop_timestamp: "1" }] });
  check("la guida in ordine, senza righe impossibili", same(guide.map((g) => [g.title, g.start]), [["Adesso", 100_000], ["Dopo", 200_000]]));

  serve(() => ({ user_info: { auth: 0 } }));
  check("credenziali cadute a metà: lo dice, non «elenco vuoto»", (await reason(x.fetchMovies(account()))) === "credenziali");
  serve((url) => (url.searchParams.get("action") === "get_live_categories" ? { status: 500, body: "" } : [{ stream_id: 1, name: "Uno" }]));
  check("senza categorie i canali ci sono lo stesso", (await x.fetchChannels(account())).channels.length === 1);
}

console.log("— I titoli");
{
  const key = m.titleKey;
  const equal: [string, string][] = [
    ["Il padrino - Parte II", "Il Padrino 2"],
    ["Kill Bill: Volume 2", "Kill Bill Vol. 2"],
    ["Dune - Parte due", "Dune Parte 2"],
    ["Spider-Man: No Way Home", "Spiderman No Way Home"],
    ["Fast & Furious", "Fast and Furious"],
    ["L'attimo fuggente", "L attimo fuggente"],
    ["E.T. l'extra-terrestre", "ET L'Extraterrestre"],
    ["Così è la vita", "Cosi e' la vita"],
    ["Rocky IV", "Rocky 4"],
    ["WALL·E", "Wall-E"],
    ["Amélie", "AMELIE"],
  ];
  for (const [a, b] of equal) check(`stesso titolo: ${a} = ${b}`, key(a) === key(b), `${key(a)} / ${key(b)}`);
  const distinct: [string, string][] = [
    ["Alien", "Aliens"],
    ["Rocky", "Rocky II"],
    ["Il padrino", "Il padrino - Parte II"],
    ["The Ring", "Ring"],
    ["Kill Bill: Volume 1", "Kill Bill: Volume 2"],
  ];
  for (const [a, b] of distinct) check(`titoli diversi: ${a} ≠ ${b}`, key(a) !== key(b));

  const has = (raw: string, title: string, year: number | null, series = false) =>
    m.readProviderName(raw, series).readings.some((r) => r.key === key(title) && r.year === year);
  check("sigla di lingua, anno e qualità", has("|IT| Il Padrino 2 (1974) FHD", "Il padrino - Parte II", 1974));
  check("nome da file", has("Il.Padrino.1972.1080p.BluRay.x264-GRP", "Il padrino", 1972));
  check("anno in coda senza parentesi", has("Il Padrino - 1972", "Il padrino", 1972));
  check("«IT» può essere il film", has("IT - Capitolo Due (2019)", "It - Capitolo due", 2019));
  check("una sigla può essere il titolo", has("JFK - Un caso ancora aperto (1991)", "JFK - Un caso ancora aperto", 1991));
  check("un numero nel titolo non è l'anno", !has("Wonder Woman 1984 (2020)", "Wonder Woman", 1984) && has("Wonder Woman 1984 (2020)", "Wonder Woman 1984", 2020) && has("Blade Runner 2049", "Blade Runner 2049", null));
  check("una serie divisa per stagioni", has("La Casa di Carta S02", "La casa di carta", null, true) && has("La Casa di Carta - Stagione 2", "La casa di carta", null, true));
  check("«Open Season 2» resta un film", !m.readProviderName("Open Season 2").readings.some((r) => r.key === "open"));
  check("una parola come «constructor» non è un'etichetta", has("The Constructor", "The Constructor", null) && m.readProviderName("The Constructor").language === null);

  const movie = (id: string, name: string, over = {}) => ({ id, name, years: [] as number[], tmdbId: null as number | null, group: "", ext: "mp4", ...over });
  const godfather = { titles: ["Il padrino"], year: 1972, tmdbId: 238 };
  const list = [
    movie("1", "Il Padrino - Parte II (1974)"),
    movie("2", "EN - Il Padrino (1972)"),
    movie("3", "IT - Il Padrino (1972) 4K", { ext: "mkv" }),
    movie("4", "IT - Il Padrino (1972) FHD"),
    movie("5", "Il Padrino (2006)"),
    movie("6", "Qualcos'altro", { tmdbId: 238 }),
    movie("7", "Il Padrino (1972)", { tmdbId: 999 }),
  ];
  const found = m.findInList(godfather, list, "it");
  check("l'id TMDB vince, poi lingua e formato", same(found.same.map((s) => s.entry.id), ["6", "4", "3", "2"]), found.same.map((s) => `${s.entry.id}:${s.certainty}:${s.score}`).join(" "));
  check("un altro anno o un altro id non è lo stesso film", !found.same.some((s) => ["1", "5", "7"].includes(s.entry.id)));
  check("ma si può proporre", found.similar.some((s) => s.id === "5") && found.similar.some((s) => s.id === "7"));
  const near = m.findInList({ titles: ["Parasite"], year: 2019, tmdbId: null }, [movie("1", "Parasite (2020)"), movie("2", "Parasite (1982)")], "it");
  check("un anno di scarto va bene, trentasette no", same(near.same.map((s) => [s.entry.id, s.certainty]), [["1", "vicino"]]));
  const cam = m.findInList({ titles: ["Dune"], year: 2021, tmdbId: null }, [movie("1", "Dune (2021) CAM"), movie("2", "Dune (2021)", { ext: "mkv" })], "it");
  check("una ripresa in sala non si propone per prima", cam.same[0].entry.id === "2");
  const swat = m.findInList({ titles: ["S.W.A.T."], year: 2003, tmdbId: null }, [movie("1", "S.W.A.T. (2003)"), movie("2", "SWAT (2003)")], "it");
  check("un acronimo con e senza punti", swat.same.length === 2);

  const channelsNamed = ["|IT| Rai 1 HD", "Rai 10", "Rai Uno", "String TV", "Ring Sport"].map((name) => ({ name }));
  check("ricerca a mano: ogni parola comincia una parola", same(m.searchList("ring", channelsNamed).map((c) => c.name), ["Ring Sport"]));
  check("«rai1» trova «Rai 1»", m.searchList("rai1", channelsNamed).some((c) => c.name === "|IT| Rai 1 HD"));
  check("una ricerca vuota non dà tutto", m.searchList("  ", channelsNamed).length === 0);

  // Cinquantamila voci: è la misura di un catalogo grande, e si cerca a ogni «Riproduci».
  const big = Array.from({ length: 50_000 }, (_, i) => movie(String(i), `IT - Film numero ${i} (${1950 + (i % 70)}) FHD`));
  big.push(movie("x", "|IT| Il Padrino (1972)"));
  const started = performance.now();
  const hit = m.findInList(godfather, big, "it");
  const took = performance.now() - started;
  check("50.000 voci in meno di un secondo", hit.same[0]?.entry.id === "x" && took < 1000, `${Math.round(took)} ms`);
}

console.log("— Le puntate");
{
  const ep = (season: number, episode: number, ext = "mp4") => ({ id: `${season}x${episode}`, season, episode, title: "", ext });
  const run = (season: number, count: number, from = 1) => Array.from({ length: count }, (_, i) => ep(season, from + i));
  const show = [...run(1, 3), ...run(2, 3)];
  check("stagione ed episodio esatti", m.findEpisode(show, { season: 2, episode: 3 }, [3, 3])?.id === "2x3");
  check("una puntata che non c'è non diventa un'altra", m.findEpisode(show, { season: 2, episode: 9 }, [3, 9]) === null);
  check("numerazione di fila dal server", m.findEpisode(run(1, 24), { season: 2, episode: 1 }, [12, 12])?.id === "1x13");
  check("la seconda stagione che manca non si pesca dalla prima", m.findEpisode(run(1, 24), { season: 2, episode: 1 }, [22, 22]) === null);
  check("numerazione di fila dalla libreria", m.findEpisode(show, { season: 1, episode: 5 }, [6])?.id === "2x2");
  check("con un buco in mezzo non si conta di fila", m.findEpisode([...run(1, 3), ...run(3, 3)], { season: 1, episode: 5 }, [6]) === null);
  check("fra due copie vince quella che il browser apre", m.findEpisode([ep(1, 1, "mkv"), ep(1, 1, "mp4")], { season: 1, episode: 1 }, null)?.ext === "mp4");
}

console.log("— «Riproduci» cerca nel server");
{
  const film = (over = {}) => ({ id: "t1", title: "Il padrino", kind: "film", year: 1972, tmdbId: 238, tmdbMediaType: "movie", links: [], seen: 0, ...over }) as any;
  const movies = [
    { stream_id: 501, name: "IT - Il Padrino (1972)", container_extension: "mp4", category_id: "1" },
    { stream_id: 502, name: "IT - Il Padrino (1972) 4K", container_extension: "mkv", category_id: "1" },
    { stream_id: 503, name: "Aladdin", container_extension: "mp4", category_id: "1" },
    { stream_id: 504, name: "Aladdin", container_extension: "mp4", category_id: "1" },
    { stream_id: 505, name: "Spirited Away (2001)", container_extension: "m3u8", category_id: "1" },
    { stream_id: 506, name: "Mission Impossible Dead Reckoning (2023)", container_extension: "mp4", category_id: "1" },
  ];
  const facts: Record<string, unknown> = {
    "503": { info: { releasedate: "1992-11-25" }, movie_data: {} },
    "504": { info: { releasedate: "2019-05-22" }, movie_data: {} },
  };
  const series = [
    { series_id: 7, name: "IT - Breaking Bad (2008)", category_id: "2" },
    { series_id: 8, name: "La Casa di Carta S01", category_id: "2" },
    { series_id: 9, name: "La Casa di Carta S02", category_id: "2" },
  ];
  const episodes: Record<string, unknown> = {
    "7": { info: {}, episodes: { "1": [{ id: "901", episode_num: 1, container_extension: "mkv" }], "2": [{ id: "905", episode_num: 5, container_extension: "mp4" }] } },
    "8": { info: {}, episodes: { "1": [{ id: "910", episode_num: 1, container_extension: "mp4" }] } },
    "9": { info: {}, episodes: { "2": [{ id: "920", episode_num: 1, container_extension: "mp4" }] } },
  };
  const panel = (url: URL) => {
    switch (url.searchParams.get("action")) {
      case "get_vod_streams":
        return movies;
      case "get_series":
        return series;
      case "get_vod_info":
        return facts[url.searchParams.get("vod_id") ?? ""] ?? { info: [], movie_data: [] };
      case "get_series_info":
        return episodes[url.searchParams.get("series_id") ?? ""] ?? { info: { name: null }, episodes: {} };
      default:
        return [];
    }
  };
  const at = { season: 1, episode: 1 };
  serve(panel);

  const godfather = await findOnXtream(film(), { account: account() }, at);
  check("trova il film e ne dà l'indirizzo", godfather.kind === "trovato" && godfather.url === `${SERVER}/movie/mario/segreto-1/501.mp4` && godfather.format === "file" && godfather.certain);
  check("le altre versioni restano a portata", godfather.kind === "trovato" && same(godfather.others.map((o) => o.id), ["502"]));
  const before = calls.length;
  await findOnXtream(film(), { account: account() }, at);
  check("la seconda volta non richiede l'elenco", calls.length === before, `${calls.length - before} chiamate in più`);

  const aladdin = await findOnXtream(film({ id: "t2", title: "Aladdin", year: 2019, tmdbId: 420817 }), { account: account() }, at);
  check("due film omonimi: decide la scheda del server", aladdin.kind === "trovato" && aladdin.entry.id === "504" && aladdin.certain, JSON.stringify(aladdin));
  const unknownYear = await findOnXtream(film({ id: "t3", title: "Aladdin", year: 0, tmdbId: undefined }), { account: account() }, at);
  check("senza un anno da confrontare chiede, non tira a indovinare", unknownYear.kind === "forse" && unknownYear.entries.length === 2, JSON.stringify(unknownYear));

  const spirited = film({ id: "t4", title: "La città incantata", year: 2001, tmdbId: 129 });
  check("senza il titolo originale non lo trova", (await findOnXtream(spirited, { account: account() }, at)).kind === "non-trovato");
  const byOriginal = await findOnXtream(spirited, { account: account(), originalTitle: async () => "Spirited Away" }, at);
  check("con il titolo originale sì, ed è un flusso HLS", byOriginal.kind === "trovato" && byOriginal.format === "hls");
  const rejected = await findOnXtream(spirited, { account: account(), originalTitle: async () => Promise.reject(new Error("offline")) }, at);
  check("TMDB che non risponde non è un errore di Xtream", rejected.kind === "non-trovato");

  const mission = await findOnXtream(film({ id: "t5", title: "Mission: Impossible - Dead Reckoning Parte uno", year: 2023, tmdbId: 575264 }), { account: account() }, at);
  check("quello che somiglia soltanto si propone", mission.kind === "forse" && mission.entries[0].id === "506", JSON.stringify(mission));
  const chosen = await findOnXtream(film(), { account: account(), pick: { kind: "film", id: "502", name: "x", group: "", ext: "mkv" } }, at);
  check("la scelta a mano vince sempre", chosen.kind === "trovato" && chosen.url.endsWith("/502.mkv"));

  const show = (over = {}) => ({ id: "s1", title: "Breaking Bad", kind: "serie", year: 2008, tmdbId: 1396, tmdbMediaType: "tv", links: [], seen: 0, seasons: 2, seasonEpisodes: [7, 13], ...over }) as any;
  const bad = await findOnXtream(show(), { account: account() }, { season: 2, episode: 5 });
  check("la puntata giusta della serie", bad.kind === "trovato" && bad.url === `${SERVER}/series/mario/segreto-1/905.mp4`, JSON.stringify(bad));
  const missing = await findOnXtream(show(), { account: account() }, { season: 2, episode: 6 });
  check("la serie c'è, la puntata no: si dice", missing.kind === "episodio-mancante" && missing.entry.id === "7");
  const heist = await findOnXtream(show({ id: "s2", title: "La casa di carta", year: 2017, tmdbId: 71446, seasonEpisodes: [9, 6] }), { account: account() }, { season: 2, episode: 1 });
  check("una serie divisa per stagioni: si apre quella giusta", heist.kind === "trovato" && heist.url.endsWith("/920.mp4") && heist.entry.id === "9", JSON.stringify(heist));
  const film2 = await findOnXtream(show({ kind: "anime", tmdbMediaType: "movie", title: "Il padrino", year: 1972, tmdbId: 238 }), { account: account() }, at);
  check("un anime che è un film si cerca fra i film", film2.kind === "trovato" && film2.entry.kind === "film");

  catalog.forgetCatalog();
  serve(() => refuse);
  const down = await findOnXtream(film(), { account: account() }, at);
  check("server spento: è un errore, non «non c'è»", down.kind === "errore" && down.failure === "non-raggiungibile", JSON.stringify(down));

  // Un elenco vecchio non deve nascondere un'uscita recente.
  serve(panel);
  await catalog.loadMovies(account());
  movies.push({ stream_id: 600, name: "IT - Novità (2026)", container_extension: "mp4", category_id: "1" });
  const fresh = film({ id: "t9", title: "Novità", year: 2026, tmdbId: undefined });
  check("in un elenco di oggi una novità non c'è ancora", (await findOnXtream(fresh, { account: account() }, at)).kind === "non-trovato");
  const realNow = Date.now;
  Date.now = () => realNow() + 2 * catalog.STALE_AFTER_MS;
  const later = await findOnXtream(fresh, { account: account() }, at);
  Date.now = realNow;
  check("due giorni dopo l'elenco si riscarica da solo", later.kind === "trovato" && later.url.endsWith("/600.mp4"), JSON.stringify(later));
}

console.log("— Chi viene prima");
{
  const film = (over = {}) => ({ id: "t1", title: "Il padrino", kind: "film", year: 1972, tmdbId: 238, tmdbMediaType: "movie", links: [], seen: 0, runtime: 175, ...over }) as any;
  const noSource = () => ({ subtitles: [], markers: [] });
  const HOME = "https://casa.test/film/{titolo}.m3u8";
  const xtream = { account: account() };
  /** Il server Xtream ha un film solo; quello di casa risponde a tutto. */
  const world = (panelIsUp: boolean) => (url: URL) => {
    if (url.host === "casa.test") return { status: 200, body: "" };
    if (!panelIsUp) return refuse;
    return url.searchParams.get("action") === "get_vod_streams" ? [{ stream_id: 501, name: "IT - Il Padrino (1972)", container_extension: "mp4", category_id: "1" }] : [];
  };
  const toHome = () => calls.filter((c) => c.includes("casa.test")).length;
  const resolve = (item: any, options = {}) => resolvePlayable(item, noSource, [HOME], { xtream, ...options });

  catalog.forgetCatalog();
  serve(world(true));
  const pinned = await resolve(film({ links: ["https://mio.test/padrino.m3u8"] }));
  check("il link messo da te vince, senza chiedere niente a nessuno", pinned.source?.url === "https://mio.test/padrino.m3u8" && calls.length === 0, JSON.stringify(calls));
  const found = await resolve(film());
  check("poi Xtream, prima degli indirizzi da provare", found.source?.via === "xtream" && found.source.url.endsWith("/501.mp4") && found.source.format === "file" && toHome() === 0, JSON.stringify(found.source));
  const elsewhere = await resolve(film({ id: "t2", title: "Un film di casa", year: 2001, tmdbId: undefined }));
  check("se non c'è, il tuo server", elsewhere.source?.via === "modello" && elsewhere.source.url.startsWith("https://casa.test/film/") && elsewhere.xtream?.kind === "non-trovato", JSON.stringify(elsewhere));

  catalog.forgetCatalog();
  serve(world(false));
  const down = await resolve(film());
  check("Xtream spento non blocca gli altri, e si sa che era spento", down.source?.via === "modello" && down.xtream?.kind === "errore", JSON.stringify(down));
  serve(world(true));
  const without = await resolve(film(), { xtream: undefined });
  check("senza account non si chiama", without.source?.via === "modello" && without.xtream === undefined && !calls.some((c) => c.startsWith(SERVER)));

  const shelf = [film(), film({ id: "t2", title: "Un film", tmdbId: 1 }), film({ id: "s1", title: "Saga 1", tmdbId: 2, collectionId: 9 }), film({ id: "s2", title: "Saga 2", tmdbId: 3, collectionId: 9 })];
  check("senza account un titolo senza indirizzo non è nel lettore", buildPlayerCatalog(shelf, noSource).length === 0);
  const searchable = buildPlayerCatalog(shelf, noSource, null, [], true);
  check("con l'account ci sono tutti", searchable.length === 4 && searchable.every((c) => c.manifestUrl === ""));
  const chained = searchable.filter((c) => c.nextInSaga).map((c) => `${c.id}→${c.nextInSaga?.id}`);
  check("dopo un film parte da solo il seguito, non uno qualsiasi", same(chained, ["s1→s2"]), chained.join(" "));
}

console.log("— L'account sul dispositivo");
{
  const profile = { expiresAt: null, maxConnections: 1, activeConnections: 0, formats: ["m3u8"] };
  useXtream.getState().connect(account(), profile);
  useXtream.getState().toggleFavourite("10");
  useXtream.getState().setPick("t1", { kind: "film", id: "502", name: "x", group: "", ext: "mkv" });
  const saved = JSON.parse(store.get("cinemate:xtream:v1") ?? "{}");
  check("si salva", saved.account?.server === SERVER && same(saved.favourites, ["10"]) && saved.picks.t1.id === "502");
  check("le scelte non contengono indirizzi", !JSON.stringify(saved.picks).includes("segreto") && !JSON.stringify(saved.picks).includes("http"));
  useXtream.getState().connect(account({ id: "a2", password: "nuova" }), profile);
  check("cambiare password non perde i preferiti", same(useXtream.getState().favourites, ["10"]));
  useXtream.getState().setPick("s1", { kind: "serie", id: "7", name: "y", group: "", ext: "" });
  useXtream.getState().connect(account({ id: "a2", server: "http://tv.esempio.test:8080", via: "ponte" }), profile);
  check("né passare dal ponte: cambia la porta, il server è lo stesso", same(useXtream.getState().favourites, ["10"]) && same(Object.keys(useXtream.getState().picks), ["t1", "s1"]));
  useXtream.getState().connect(account({ id: "a2", via: "file" }), null);
  check("con un file le serie cambiano numero, i film no", same(Object.keys(useXtream.getState().picks), ["t1"]) && useXtream.getState().profile === null);
  useXtream.getState().connect(account({ id: "a3", server: "https://altro.test" }), profile);
  check("cambiare server sì: i numeri sono i suoi", useXtream.getState().favourites.length === 0 && same(useXtream.getState().picks, {}));
  useXtream.getState().disconnect();
  check("scollegare cancella le credenziali", !store.has("cinemate:xtream:v1") && useXtream.getState().account === null);

  // Quello che è salvato può essere rovinato: si tiene il buono e non si inventa il resto.
  const reopen = async (saved: unknown) => {
    store.set("cinemate:xtream:v1", typeof saved === "string" ? saved : JSON.stringify(saved));
    const fresh = await import(`../../src/store/useXtream.ts?prova=${Math.random()}`);
    return fresh.useXtream.getState();
  };
  const dirty = await reopen({ account: account(), profile: "?", searchOnPlay: "sì", favourites: ["10", 3, null], picks: { t1: { kind: "film", id: "502", name: "x", group: "", ext: "mkv" }, t2: { kind: "canale" }, t3: 4 } });
  check("un dato rovinato non scollega l'account", dirty.account?.username === "mario" && dirty.profile === null && dirty.searchOnPlay === true && dirty.openOutside === false);
  check("restano solo le scelte leggibili", same(dirty.favourites, ["10"]) && same(Object.keys(dirty.picks), ["t1"]));
  const { via: _, ...older } = account();
  const vias: string[] = [];
  for (const over of [{ viaReader: true }, { viaReader: false }, { via: "piccione" }]) vias.push((await reopen({ account: { ...older, ...over } })).account?.via);
  check("un account salvato prima del ponte resta collegato", same(vias, ["lettore", "diretto", "diretto"]), vias.join(" "));
  const halved = await reopen({ account: { server: SERVER, username: "mario" }, favourites: ["10"] });
  check("un account a metà è nessun account", halved.account === null && halved.favourites.length === 0);
  check("un archivio illeggibile pure", (await reopen("{rotto")).account === null);
  store.delete("cinemate:xtream:v1");

  const { readFileSync } = await import("node:fs");
  const backup = readFileSync(new URL("../../src/lib/backup.ts", import.meta.url), "utf8");
  check("il backup non sa niente di Xtream", !/xtream/i.test(backup));
}

console.log(failures === 0 ? "\nTutto a posto." : `\n${failures} prove fallite.`);
process.exit(failures === 0 ? 0 : 1);
