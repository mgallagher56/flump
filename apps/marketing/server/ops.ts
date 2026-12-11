import { BUSINESS_DETAILS } from "@flump/business-details";
import express from "express";
import type { RequestHandler, Router } from "express";
import { analyticsFlagWarning } from "./analytics";
import { buildSecurityTxt, normaliseSecurityContact } from "./security";
import { indexingFlagWarning, isIndexingAllowed, normaliseSiteUrl, sitemapRouter } from "./sitemap";

type Env = Record<string, string | undefined>;

/** Sets X-Robots-Tag: noindex, nofollow on every response unless ALLOW_INDEXING and FLUMP_LAUNCH are both exactly "true". */
export function noindexMiddleware(env: Env = process.env): RequestHandler {
  return (_req, res, next) => {
    if (!isIndexingAllowed(env)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  };
}

/** The robots.txt body: Allow (with the sitemap once SITE_URL is set) only when indexing is allowed. */
export function robotsTxt(env: Env): string {
  const origin = normaliseSiteUrl(env.SITE_URL);
  return isIndexingAllowed(env)
    ? `User-agent: *\nAllow: /\n${origin ? `Sitemap: ${origin}/sitemap.xml\n` : ""}`
    : "User-agent: *\nDisallow: /\n";
}

/** The /healthz body. */
export const HEALTH_BODY = { status: "ok" } as const;

/** GET /healthz and GET /robots.txt. Must be mounted before static/SPA handlers. */
export function opsRouter(env: Env = process.env): Router {
  const router = express.Router();

  router.get("/healthz", (_req, res) => {
    res.status(200).set("Cache-Control", "no-store").json(HEALTH_BODY);
  });

  router.get("/robots.txt", (_req, res) => {
    res.status(200).type("text/plain").send(robotsTxt(env));
  });

  return router;
}

/** The config contact, once it is a real address. A placeholder never reaches security.txt. */
function configuredSecurityContact(): string | undefined {
  const { value, isPlaceholder } = BUSINESS_DETAILS.securityContact;
  return isPlaceholder ? undefined : value;
}

/**
 * The security.txt body from SECURITY_CONTACT or the business-details contact, or undefined when
 * neither is a valid address (the static `public/.well-known/security.txt` then stands).
 */
export function securityTxtBody(env: Env, now: Date): string | undefined {
  const contact = normaliseSecurityContact(env.SECURITY_CONTACT ?? configuredSecurityContact());
  return contact ? buildSecurityTxt(contact, now) : undefined;
}

/**
 * GET /.well-known/security.txt, only when SECURITY_CONTACT (or a non-placeholder business-details contact) is a valid email or https URL.
 * Otherwise it calls `next()` so `sirv` (with `dotfiles: true`) serves the static `.well-known/security.txt`.
 * Expiry is computed per request when served dynamically, so it never goes stale.
 */
export function securityTxtRouter(
  env: Env = process.env,
  now: () => Date = () => new Date(),
): Router {
  const router = express.Router();

  router.get("/.well-known/security.txt", (_req, res, next) => {
    const body = securityTxtBody(env, now());
    if (body === undefined) {
      next();
      return;
    }
    res.status(200).type("text/plain").send(body);
  });

  return router;
}

/** Wires the noindex header and ops routes onto an app; call before any other handler. */
export function registerOps(app: express.Express, env: Env = process.env): void {
  const warning = indexingFlagWarning(env);
  if (warning) {
    // oxlint-disable-next-line eslint/no-console -- server log: start-up warning for a misset flag.
    console.warn(warning);
  }
  const analyticsWarning = analyticsFlagWarning(env);
  if (analyticsWarning) {
    // oxlint-disable-next-line eslint/no-console -- server log: start-up warning for a misset flag.
    console.warn(analyticsWarning);
  }
  app.use(noindexMiddleware(env));
  app.use(opsRouter(env));
  app.use(sitemapRouter(env));
  app.use(securityTxtRouter(env));
}
