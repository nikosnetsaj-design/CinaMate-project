// Il ponte di CineMate, per Cloudflare Workers.
//
// Una pagina sicura (https) non può chiamare un server che parla solo http, né
// leggere un sito che non gliene dà il permesso. Questo programma sì: riceve un
// indirizzo da CineMate, fa la richiesta e restituisce la risposta, video
// compresi, un pezzo alla volta. Non conserva niente.
import { connect } from "cloudflare:sockets";

// La parola segreta: senza, chiunque trovi l'indirizzo userebbe il ponte a nome
// tuo. Il pulsante di CineMate la fa chiedere a Cloudflare, che la tiene fra i
// segreti del Worker; nel codice da incollare a mano CineMate la scrive qui.
const SEGRETO = "";

const MAX_REDIRECTS = 5;
const MAX_HEAD_BYTES = 64 * 1024;

const COMMON_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD",
  "access-control-allow-headers": "range",
  "access-control-expose-headers": "accept-ranges, content-length, content-range, x-cinemate-ponte",
  "access-control-max-age": "86400",
  "cache-control": "no-store, no-transform",
  // Da qui CineMate capisce che può affidargli anche i video.
  "x-cinemate-ponte": "ok",
};

// Che tipo di file è, quando il server non lo dice: senza, Safari non lo apre.
const TYPES = {
  m3u8: "application/vnd.apple.mpegurl",
  ts: "video/mp2t",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // I nomi dei parametri non sono a caso. Cloudflare tiene un registro degli
    // indirizzi che riceve e copre il valore di quelli che si chiamano così: in
    // `pass` c'è l'indirizzo da far passare, e con Xtream contiene la password.
    // `k` e `u` sono i nomi di prima, per chi ha ancora l'indirizzo vecchio.
    const word = url.searchParams.get("key") ?? url.searchParams.get("k");
    const wanted = url.searchParams.get("pass") ?? url.searchParams.get("u");
    const secret = SEGRETO || env.SEGRETO;
    if (!secret || word !== secret) return reply(403, "no", "parola");
    if (request.method === "OPTIONS") return reply(204, null);
    if (request.method !== "GET" && request.method !== "HEAD") return reply(405, "solo GET e HEAD");

    let target;
    try {
      target = webAddress(wanted);
    } catch {
      return reply(400, "indirizzo mancante o non valido");
    }
    if (target.host === url.host) return reply(400, "il ponte non porta a se stesso");

    const through = (address) => `${url.origin}${url.pathname}?key=${encodeURIComponent(secret)}&pass=${encodeURIComponent(address)}`;
    try {
      const { response, from } = await follow(target, request);
      // Con questi numeri Cloudflare dice che dall'altra parte non c'è nessuno.
      if (response.status >= 520 && response.status <= 530) throw new Error("server spento");
      return await deliver(response, from, target, request.method, through);
    } catch {
      return reply(502, "il server non risponde", "muto");
    }
  },
};

// Una risposta del ponte e non del server: `why` dice a CineMate come spiegarla.
function reply(status, text, why = "ok") {
  return new Response(text, { status, headers: { ...COMMON_HEADERS, "x-cinemate-ponte": why } });
}

// Un fornitore può dire di no con un numero inventato, come 884. Una risposta web
// non lo può avere: senza questo, il suo no diventerebbe «non risponde».
function webStatus(status) {
  return status > 599 ? 403 : status;
}

function webAddress(address, base) {
  const url = new URL(address, base);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("solo http e https");
  return url;
}

// I rimandi si seguono qui, uno per uno: un server Xtream manda spesso il video a
// un indirizzo fatto di soli numeri, dove `fetch` da un Worker non può andare.
async function follow(target, request) {
  const headers = new Headers({ accept: "*/*" });
  for (const name of ["user-agent", "accept-language", "range", "if-range"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  let from = target;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = isBareIp(from.hostname)
      ? await fetchFromIp(from, request.method, headers)
      : await fetch(from, { method: request.method, headers, redirect: "manual", cache: "no-store" });
    const location = response.status >= 300 && response.status < 400 && response.headers.get("location");
    if (!location) return { response, from };
    await response.body?.cancel();
    from = webAddress(location, from);
  }
  throw new Error("troppi rimandi");
}

function isBareIp(hostname) {
  return hostname.startsWith("[") || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
}

async function deliver(response, from, target, method, through) {
  const headers = new Headers(COMMON_HEADERS);
  for (const name of ["content-type", "content-length", "content-range", "content-encoding", "accept-ranges", "etag", "last-modified"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  let type = response.headers.get("content-type")?.toLowerCase() ?? "";
  // Dopo un rimando l'indirizzo può non avere più l'estensione: vale quella chiesta.
  const known = typeOf(from) ?? typeOf(target);
  if (known && /^$|octet-stream|force-download|text\/plain/.test(type)) {
    type = known;
    headers.set("content-type", type);
  }

  if (method === "GET" && response.status === 200 && type.includes("mpegurl")) {
    const text = await response.text();
    headers.delete("content-length");
    headers.delete("content-encoding");
    return new Response(rewritePlaylist(text, from, through), { headers });
  }
  return new Response(response.body, { status: webStatus(response.status), headers });
}

function typeOf(url) {
  const extension = /\.(\w+)$/.exec(url.pathname)?.[1].toLowerCase() ?? "";
  return Object.hasOwn(TYPES, extension) ? TYPES[extension] : null;
}

// Una playlist è un elenco di indirizzi: devono tornare tutti a passare di qui.
function rewritePlaylist(text, from, through) {
  const rewrite = (address) => {
    try {
      return through(webAddress(address, from).href);
    } catch {
      return address;
    }
  };
  return text
    .split("\n")
    .map((raw) => {
      const line = raw.trim();
      if (line.startsWith("#")) return line.replace(/URI="([^"]+)"/g, (_, address) => `URI="${rewrite(address)}"`);
      return line && rewrite(line);
    })
    .join("\n");
}

// La richiesta scritta a mano, per gli indirizzi fatti di soli numeri. In HTTP/1.0
// perché la risposta arrivi tutta di fila, senza pezzi da ricucire: così la porta
// Cloudflare da sé, e un film non consuma il tempo di calcolo del piano gratuito.
async function fetchFromIp(url, method, headers) {
  const secure = url.protocol === "https:";
  const socket = connect(
    { hostname: url.hostname.replace(/^\[|\]$/g, ""), port: Number(url.port) || (secure ? 443 : 80) },
    { secureTransport: secure ? "on" : "off", allowHalfOpen: false },
  );
  const request = [`${method} ${url.pathname}${url.search} HTTP/1.0`, `host: ${url.host}`, "connection: close"];
  for (const [name, value] of headers) request.push(`${name}: ${value}`);
  const writer = socket.writable.getWriter();
  await writer.write(new TextEncoder().encode(`${request.join("\r\n")}\r\n\r\n`));
  writer.releaseLock();

  const reader = socket.readable.getReader();
  let bytes = new Uint8Array(0);
  let head = null;
  while (!head) {
    const { value, done } = await reader.read();
    if (done || bytes.length > MAX_HEAD_BYTES) throw new Error("risposta interrotta");
    bytes = join(bytes, value);
    head = /^[^]*?\r?\n\r?\n/.exec(new TextDecoder("latin1").decode(bytes))?.[0] ?? null;
  }

  const [first, ...fields] = head.trim().split(/\r?\n/);
  const status = webStatus(Number(/^HTTP\/\S+ (\d{3})/.exec(first)?.[1]));
  const answer = new Headers();
  for (const field of fields) {
    const colon = field.indexOf(":");
    if (colon > 0) answer.append(field.slice(0, colon).trim(), field.slice(colon + 1).trim());
  }
  if (!(status >= 200) || answer.has("transfer-encoding")) throw new Error("risposta incomprensibile");
  if (method === "HEAD" || status === 204 || status === 304) {
    await socket.close();
    return new Response(null, { status, headers: answer });
  }

  const length = answer.get("content-length");
  const { readable, writable } = length ? new FixedLengthStream(Number(length)) : new IdentityTransformStream();
  void pour(bytes.subarray(head.length), reader, socket, writable);
  return new Response(readable, { status, headers: answer });
}

async function pour(rest, reader, socket, writable) {
  try {
    const writer = writable.getWriter();
    if (rest.length) await writer.write(rest);
    writer.releaseLock();
    reader.releaseLock();
    await socket.readable.pipeTo(writable);
  } catch {
    // Chi guardava ha chiuso, o il server ha smesso a metà: lo dice già la
    // risposta, che si interrompe.
  }
}

function join(a, b) {
  const both = new Uint8Array(a.length + b.length);
  both.set(a);
  both.set(b, a.length);
  return both;
}
