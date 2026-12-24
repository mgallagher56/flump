/**
 * Loaded into the backend and Metro before anything else. Both listen on every address when they are
 * given no host, which would let the network reach a run. This keeps them on this machine: an iPhone
 * simulator is on it, and the Android emulator reaches it as 10.0.2.2.
 */
import http from "node:http";
import net from "node:net";

const LOOPBACK = "127.0.0.1";

// In Node an http server listens through net's. In Bun it has a `listen` of its own.
for (const { prototype } of [net.Server, http.Server]) {
  if (!Object.hasOwn(prototype, "listen")) {
    continue;
  }
  const { listen } = prototype;
  prototype.listen = function listenOnLoopback(first, second, ...rest) {
    if (typeof first === "object" && first !== null) {
      const where = "port" in first ? { ...first, host: LOOPBACK } : first;
      return listen.call(this, where, second, ...rest);
    }
    // A port, then perhaps a host.
    const after = typeof second === "string" || second == null ? rest : [second, ...rest];
    return listen.call(this, first, LOOPBACK, ...after);
  };
}
