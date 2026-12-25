import {
  ETAG_HEADER,
  IDEMPOTENT_REPLAYED_HEADER,
  NEXT_CURSOR_HEADER,
  RECEIPT_IMAGE_MIME_TYPES,
  RECEIPT_MAX_PDF_BYTES,
  RECEIPT_MIME_TYPES,
  RESEND_WEBHOOK_MAX_BYTES,
  REVENUECAT_WEBHOOK_MAX_BYTES,
  STRIPE_WEBHOOK_MAX_BYTES,
} from "@flump/api-contract";
import type { BaseRoute } from "@flump/api-contract";
import type { INestApplication } from "@nestjs/common";
import { json, raw, Router } from "express";
import helmet from "helmet";
import { isProductionLike } from "../auth/mcp-access";
import { resolveCorsOrigins } from "./cors.config";
import type { BackendEnv } from "./env.schema";
import { v1AliasMiddleware } from "./v1-alias.middleware";

export const DEFAULT_JSON_LIMIT = "1mb";
/**
 * A receipt upload (see `receiptBody`) is the file's own bytes, read only when the
 * Content-Type is a receipt type, up to the largest per-type cap (a PDF). The route then holds
 * each type to its own cap. Receipts no longer travel inside JSON, so every JSON body, the tax
 * routes' included, has the default limit.
 */
export const RECEIPT_RAW_LIMIT = RECEIPT_MAX_PDF_BYTES;
export const STRIPE_WEBHOOK_RAW_LIMIT = STRIPE_WEBHOOK_MAX_BYTES;
const STRIPE_WEBHOOK_PATH = "/webhooks/stripe";
const REVENUECAT_WEBHOOK_RAW_LIMIT = REVENUECAT_WEBHOOK_MAX_BYTES;
const REVENUECAT_WEBHOOK_PATH = "/webhooks/revenuecat";
const RESEND_WEBHOOK_PATH = "/webhooks/resend";

export function parseTrustProxyHops(raw: string | undefined): number | undefined {
  const value = raw?.trim();
  if (!value) {
    return undefined;
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(`TRUST_PROXY_HOPS must be a non-negative integer, got "${value}"`);
  }
  return Number(value);
}

/**
 * `TRUST_PROXY_HOPS` overrides; otherwise 1 hop when on Railway (RAILWAY_ENVIRONMENT) or
 * NODE_ENV=production, else unset. Railway terminates TLS at one edge proxy: without
 * trusting it, req.ip is the proxy for every client. SECURITY: a hop count is only safe
 * behind Railway's edge, which overwrites the client-supplied X-Forwarded-For; elsewhere a
 * client can spoof its IP and evade the failed-auth limiter.
 *
 * The web server may instead call over Railway's private network (BACKEND_INTERNAL_URL), with no
 * edge in between. It sends no X-Forwarded-For (it builds its headers afresh), so req.ip is then
 * the socket peer, the web server itself, as the edge's entry for it was before; each browser is
 * still keyed by the signed client IP (security/signed-client-ip.ts), which does not depend on
 * the route. Only services inside the project can reach the private network.
 *
 * SECURITY: with trust proxy 1, any service inside the Railway project that calls over the
 * private network can set X-Forwarded-For and choose req.ip. Today the only such caller is the
 * web server, which sends none. Adding a service that proxies user traffic to the backend over
 * the private network (and forwards X-Forwarded-For) would reopen IP spoofing for the per-IP
 * limits. The browser's address must keep coming from the signed client IP header, never from
 * X-Forwarded-For.
 */
export function resolveTrustProxyHops(env: Record<string, string | undefined>): number | undefined {
  const explicit = parseTrustProxyHops(env.TRUST_PROXY_HOPS);
  if (explicit !== undefined) {
    return explicit;
  }
  return isProductionLike(env) ? 1 : undefined;
}

export function securityEnv(
  env: Pick<
    BackendEnv,
    "NODE_ENV" | "RAILWAY_ENVIRONMENT" | "CORS_ALLOWED_ORIGINS" | "TRUST_PROXY_HOPS"
  >,
): Record<string, string | undefined> {
  return {
    NODE_ENV: env.NODE_ENV,
    RAILWAY_ENVIRONMENT: env.RAILWAY_ENVIRONMENT,
    CORS_ALLOWED_ORIGINS: env.CORS_ALLOWED_ORIGINS,
    TRUST_PROXY_HOPS: env.TRUST_PROXY_HOPS?.toString(),
  };
}

/** What the contract's receipt routes take: any receipt, or a photo only. */
const RECEIPT_BODY_TYPES: ReadonlyArray<ReadonlyArray<string>> = [
  RECEIPT_MIME_TYPES,
  RECEIPT_IMAGE_MIME_TYPES,
];

/**
 * Reads a receipt's bytes on exactly the routes the contract says take one, matched by method and
 * path as the routes themselves are. On any other route the file would reach a check that expects
 * JSON fields and takes each byte for one: 4 MB held the whole server for over 10 seconds.
 */
function receiptBody(routes: ReadonlyArray<BaseRoute>): Router {
  const router = Router();
  for (const { method, path, rawBody } of routes) {
    const types = RECEIPT_BODY_TYPES.find((list) => list === rawBody?.contentTypes);
    if (!types) {
      continue;
    }
    const parse = raw({ type: [...types], limit: RECEIPT_RAW_LIMIT });
    const route = router.route(`/${path}`);
    if (method === "PUT") {
      route.put(parse);
    } else if (method === "POST") {
      route.post(parse);
    } else {
      throw new Error(`receiptBody: no parser for ${method} ${path}`);
    }
  }
  return router;
}

const CORS_EXPOSED_HEADERS: ReadonlyArray<string> = [
  NEXT_CURSOR_HEADER,
  ETAG_HEADER,
  IDEMPOTENT_REPLAYED_HEADER,
  "Deprecation",
  "Sunset",
  "Link",
  "Retry-After",
  "x-request-id",
];

/**
 * CORS, security headers, body limits and proxy trust for the JSON API.
 * The Nest app must be created with `bodyParser: false`: the parsers below
 * replace the default one (receipt files first, for their larger limit). `routes` is the
 * product's API, which says where a receipt is sent.
 */
export function applySecurity(
  app: INestApplication,
  env: Record<string, string | undefined>,
  routes: ReadonlyArray<BaseRoute>,
): void {
  const origins = resolveCorsOrigins(env);
  const trustProxyHops = resolveTrustProxyHops(env);

  const instance = app.getHttpAdapter().getInstance();
  instance.disable("x-powered-by");
  if (trustProxyHops !== undefined) {
    instance.set("trust proxy", trustProxyHops);
  }

  // First, so every later middleware and route sees the canonical (unversioned) path.
  app.use(v1AliasMiddleware);
  // Browsers hide response headers from scripts unless listed: the paging cursor, the resource
  // version and the idempotent-replay flag are part of the API (BE-09, docs/api/versioning.md).
  app.enableCors({ origin: origins, credentials: false, exposedHeaders: CORS_EXPOSED_HEADERS });
  app.use(
    // nosemgrep: ajinabraham.njsscan.good.good_helmet_checks.helmet_header_check_csp, ajinabraham.njsscan.good.good_helmet_checks.helmet_header_referrer_policy -- informational rules confirming CSP and Referrer-Policy are set; not a defect
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      strictTransportSecurity: { maxAge: 15_552_000, includeSubDomains: true },
      xContentTypeOptions: true,
      referrerPolicy: { policy: "no-referrer" },
      xPoweredBy: false,
    }),
  );
  app.use(receiptBody(routes));
  // Stripe signature verification requires the exact raw bytes on this path only.
  app.use(STRIPE_WEBHOOK_PATH, raw({ type: "application/json", limit: STRIPE_WEBHOOK_RAW_LIMIT }));
  // The RevenueCat webhook body is parsed only after its Authorization header is checked.
  app.use(
    REVENUECAT_WEBHOOK_PATH,
    raw({ type: "application/json", limit: REVENUECAT_WEBHOOK_RAW_LIMIT }),
  );
  // Resend signs the exact bytes it sends.
  app.use(RESEND_WEBHOOK_PATH, raw({ type: "application/json", limit: RESEND_WEBHOOK_MAX_BYTES }));
  app.use(json({ limit: DEFAULT_JSON_LIMIT }));
}
