import { connect as openSocket } from "node:net";
import { Readable, Writable } from "node:stream";

/** Il `connect` di Cloudflare Workers, con le sole parti che il ponte usa. */
export function connect({ hostname, port }) {
  const socket = openSocket({ host: hostname, port });
  return {
    readable: Readable.toWeb(socket),
    writable: Writable.toWeb(socket),
    close: async () => void socket.destroy(),
  };
}
