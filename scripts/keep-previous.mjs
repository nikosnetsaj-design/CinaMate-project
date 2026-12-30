import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Lascia online, accanto alla versione nuova, i file di quella che sostituisce.
 *
 * A ogni pubblicazione i pezzi dell'app cambiano nome, e GitHub Pages butta quelli
 * di prima. Chi ha CineMate aperta in quel momento ha in mano la versione vecchia:
 * al primo tocco su una pagina non ancora aperta chiede un file che non c'è più.
 * Così invece quella versione continua a funzionare, finché non si ricarica.
 *
 * Si parte dalla pagina online e si seguono i nomi scritti nei file. Quelli di due
 * versioni fa non li nomina più nessuno: alla pubblicazione dopo spariscono da soli.
 *
 *   node scripts/keep-previous.mjs https://tuonome.github.io/progetto/ [dist]
 *
 * È una cortesia e non una condizione: se il sito non risponde si pubblica lo stesso.
 */
const [site, dist = "dist"] = process.argv.slice(2);

/** Come li chiama la build: il nome, un'impronta di otto caratteri, l'estensione. */
const ASSET = /[\w.-]+-[\w-]{8}\.\w{2,5}\b/g;
const AT_ONCE = 10;

const seen = new Set();
let kept = 0;

async function download(path) {
  const response = await fetch(new URL(path, site), { signal: AbortSignal.timeout(20_000) });
  return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
}

/** I file nominati qui dentro e non ancora visti. */
function named(bytes) {
  const names = new Set(bytes?.toString("latin1").match(ASSET));
  const fresh = [...names].filter((name) => !seen.has(name));
  for (const name of fresh) seen.add(name);
  return fresh;
}

async function keep(name) {
  const path = join(dist, "assets", name);
  // Stessa impronta, stesso file: c'è già lui, e ci sono già quelli che nomina.
  if (existsSync(path)) return [];
  const bytes = await download(`assets/${name}`);
  if (!bytes) return [];
  writeFileSync(path, bytes);
  kept++;
  return named(bytes);
}

try {
  const queue = named(await download(""));
  while (queue.length) queue.push(...(await Promise.all(queue.splice(0, AT_ONCE).map(keep))).flat());
  console.log(`Della versione di prima restano online ${kept} file.`);
} catch (error) {
  console.log(`La versione di prima non si legge (${error.message}): si pubblica solo la nuova.`);
}
