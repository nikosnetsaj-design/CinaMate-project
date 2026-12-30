import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(specifier, context, next) {
  // Esiste solo dentro un Worker: nelle prove di `ponte/worker.js` lo imita Node.
  if (specifier === "cloudflare:sockets") return next(new URL("./cloudflare-sockets.mjs", import.meta.url).href, context);
  if (specifier.startsWith(".") || specifier.startsWith("/")) {
    try { return await next(specifier, context); } catch (e) {
      for (const ext of [".ts", ".tsx"]) {
        try {
          const url = new URL(specifier + ext, context.parentURL);
          if (existsSync(fileURLToPath(url))) return await next(specifier + ext, context);
        } catch {}
      }
      throw e;
    }
  }
  return next(specifier, context);
}
