import type { Options } from "express-rate-limit";

/**
 * Options for the per-IP limits on routes that read files from disk (the SSR catch-all and the
 * brand book page). Pass them to express-rate-limit's `rateLimit()` at the route itself, so the
 * limit sits next to what it guards. Health, robots, security.txt and static assets are mounted
 * before those limits and stay exempt. Behind Railway the client IP comes from req.ip, so
 * `trust proxy` must be set to one hop. The store is express-rate-limit's in-memory one, which
 * clears expired windows itself.
 */
export function pageRateLimit({ limit = 120, windowMs = 60_000 } = {}): Partial<Options> {
  return {
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).type("text/plain").end("Too Many Requests");
    },
  };
}
