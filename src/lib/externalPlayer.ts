/**
 * Aprire un video fuori da CineMate.
 *
 * Una pagina non apre tutto: un server senza `https`, un `.mkv` con l'audio in
 * AC-3, un canale in `ts` continuo. Un lettore installato sul dispositivo sì, e
 * ogni sistema ha il suo modo di dargli un indirizzo. Qui ci sono solo quelli
 * scritti nella documentazione di chi fa l'app:
 *
 *   - VLC su iPhone e iPad: `vlc-x-callback://x-callback-url/stream?url=`
 *     (wiki.videolan.org/Documentation:IOS);
 *   - Infuse su iPhone, iPad e Mac: `infuse://x-callback-url/play?url=`
 *     (support.firecore.com, «Infuse API»);
 *   - Android: un «intent», a VLC o a qualunque app che apra un video
 *     (developer.chrome.com/docs/android/intents).
 *
 * VLC per computer non ha un indirizzo suo: lì la strada è un file `.m3u`, che
 * il sistema apre con il lettore che gli hai associato.
 *
 * Un indirizzo Xtream contiene utente e password, quindi questi collegamenti
 * pure: si costruiscono quando servono, non si salvano e non vanno nei registri.
 */

export type DeviceKind = "ios" | "android" | "mac" | "altro";

export function deviceKind(device: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator): DeviceKind {
  if (/android/i.test(device.userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(device.userAgent)) return "ios";
  // iPadOS si presenta come un Mac: lo tradisce lo schermo, che un Mac non ha tattile.
  if (/macintosh/i.test(device.userAgent)) return device.maxTouchPoints > 1 ? "ios" : "mac";
  return "altro";
}

/**
 * Se una scheda del browser apre da sola questo indirizzo.
 *
 * È la strada più corta per un server senza `https`: il divieto vale per quello
 * che una pagina sicura si porta dentro, non per una scheda che ci va da sola. Un
 * film in `mp4` lo apre ogni browser; una diretta in `m3u8` solo quello di Apple,
 * che la sa leggere di suo, mentre gli altri la salvano come un documento.
 */
export function opensInBrowser(url: string, device: DeviceKind, userAgent = navigator.userAgent): boolean {
  const ext = /\.(\w+)(?:[?#].*)?$/.exec(url)?.[1].toLowerCase() ?? "";
  if (["mp4", "m4v"].includes(ext)) return true;
  if (!["m3u8", "mov"].includes(ext)) return false;
  // Su iPhone e iPad ogni browser è fatto con il motore di Safari; sul Mac no.
  return device === "ios" || (device === "mac" && isSafari(userAgent));
}

/** Se la scheda che si apre è di Safari: il pulsante lo chiama per nome. */
export function isSafari(userAgent = navigator.userAgent): boolean {
  // Un'app messa sulla schermata Home non si presenta come Safari, ma lo è.
  return /AppleWebKit/.test(userAgent) && !/Chrom|CriOS|FxiOS|Edg|OPR|OPiOS|OPT\/|DuckDuckGo|Android/i.test(userAgent);
}

export interface ExternalPlayer {
  /** `scegli` lascia decidere al sistema fra le app installate. */
  id: "vlc" | "infuse" | "scegli";
  href: string;
}

export function externalPlayers(url: string, title: string, device: DeviceKind): ExternalPlayer[] {
  const address = encodeURIComponent(url);
  const vlc: ExternalPlayer = { id: "vlc", href: `vlc-x-callback://x-callback-url/stream?url=${address}` };
  const infuse: ExternalPlayer = {
    id: "infuse",
    href: `infuse://x-callback-url/play?url=${address}&filename=${encodeURIComponent(title)}`,
  };
  switch (device) {
    case "ios":
      return [vlc, infuse];
    case "android":
      return [
        { id: "vlc", href: androidIntent(url, title, "org.videolan.vlc") },
        { id: "scegli", href: androidIntent(url, title) },
      ];
    case "mac":
      return [infuse];
    case "altro":
      return [];
  }
}

function androidIntent(url: string, title: string, packageName?: string): string {
  const cut = url.indexOf("://");
  const fields = [
    `scheme=${url.slice(0, cut)}`,
    "action=android.intent.action.VIEW",
    ...(packageName ? [`package=${packageName}`] : []),
    "type=video/*",
    `S.title=${encodeURIComponent(title)}`,
  ];
  return `intent://${url.slice(cut + 3)}#Intent;${fields.join(";")};end`;
}

/** Il file che ogni lettore per computer sa aprire: una playlist con una voce sola. */
export function playlistText(url: string, title: string): string {
  return `#EXTM3U\n#EXTINF:-1,${title.replace(/[\r\n]+/g, " ")}\n${url}\n`;
}

export function playlistName(title: string): string {
  const clean = title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${clean || "video"}.m3u`;
}
