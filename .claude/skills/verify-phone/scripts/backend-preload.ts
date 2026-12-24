/**
 * Loaded into the real backend before its own code (`bun --preload`). The backend runs unchanged,
 * but its calls to other companies go to this run's stand-ins (outside.ts): WorkOS's signing keys,
 * whose address is fixed in the code, and Resend. Any other address off this computer is refused and
 * written to the backend log as `[verify-phone] blocked`, so a run can never reach a real service.
 */
const { OUTSIDE_URL } = process.env;
if (!OUTSIDE_URL) {
  throw new Error("OUTSIDE_URL is not set: start the backend through verify-phone");
}
const STOOD_IN = new Set(["api.workos.com", "api.resend.com"]);
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
const real = globalThis.fetch;

globalThis.fetch = Object.assign(
  (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (LOCAL.has(url.hostname)) {
      return real(input, init);
    }
    if (!STOOD_IN.has(url.hostname)) {
      console.warn(`[verify-phone] blocked ${url.hostname}`);
      return Promise.reject(new TypeError(`verify-phone blocked ${url.hostname}`));
    }
    const standIn = new URL(url.pathname + url.search, OUTSIDE_URL);
    return real(input instanceof Request ? new Request(standIn, input) : standIn, init);
  },
  { preconnect: real.preconnect },
);
