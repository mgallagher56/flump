import { timingSafeEqual } from "node:crypto";
import { isIPv6 } from "node:net";

/**
 * The pre-launch password gate (owner, 17 December 2026: the site must not be public before
 * launch). When `SITE_PREVIEW_PASSWORD` is set, the marketing site and the web app answer every
 * request except their health check with HTTP Basic authentication. The password is the secret:
 * any user name is accepted unless `SITE_PREVIEW_USER` names one. Unset (local, CI, launch), the
 * gate is off. Server-only: a separate entry point so the phone app never bundles `node:crypto`.
 */
type Env = Record<string, string | undefined>;

export interface PreviewGateResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/** Paths Railway's health check reaches without a password. */
const OPEN_PATHS = new Set(["/healthz"]);

/**
 * Equal-time comparison. Both sides are padded to the same length (timingSafeEqual needs that) and
 * the lengths are compared after, so the time depends only on the longer input, never on where
 * the first difference is. No hashing: this compares, it never stores a password.
 */
function sameText(given: string, expected: string): boolean {
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(expected, "utf8");
  const length = Math.max(a.length, b.length, 1);
  const paddedA = Buffer.alloc(length);
  const paddedB = Buffer.alloc(length);
  a.copy(paddedA);
  b.copy(paddedB);
  const contentSame = timingSafeEqual(paddedA, paddedB);
  return contentSame && a.length === b.length;
}

function credentialsFrom(header: string | undefined): { user: string; password: string } | null {
  const match = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header ?? "");
  if (!match?.[1]) {
    return null;
  }
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const colon = decoded.indexOf(":");
  if (colon < 0) {
    return null;
  }
  return { user: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

/**
 * Null when the request may go on, otherwise the 401 to send. `path` is the request path without
 * its query; `authorization` is the request's Authorization header.
 */
export function previewGate(
  env: Env,
  path: string,
  authorization: string | undefined,
): PreviewGateResponse | null {
  const password = env.SITE_PREVIEW_PASSWORD;
  if (!password || OPEN_PATHS.has(path)) {
    return null;
  }
  const expectedUser = env.SITE_PREVIEW_USER;
  const given = credentialsFrom(authorization);
  // Both comparisons always run, so a wrong user name takes as long as a wrong password.
  const userOk = sameText(given?.user ?? "", expectedUser || (given?.user ?? ""));
  const passwordOk = sameText(given?.password ?? "", password);
  if (given && userOk && passwordOk) {
    return null;
  }
  return {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Flump preview", charset="UTF-8"',
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
    body: "Flump is not open yet.",
  };
}

const MAX_WRONG_ANSWERS = 10;
const WRONG_ANSWER_WINDOW_MS = 15 * 60_000;
const MAX_ADDRESSES = 10_000;

function addressKey(ip: string | undefined): string {
  const bare = ip?.split("%")[0] ?? "";
  if (!isIPv6(bare)) {
    return bare;
  }
  const [head = "", tail = ""] = new URL(`http://[${bare}]/`).hostname.slice(1, -1).split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = Array<string>(8 - start.length - end.length).fill("0");
  const groups = [...start, ...zeros, ...end];
  if (groups.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    return groups
      .slice(6)
      .map((group) => Number.parseInt(group, 16))
      .flatMap((group) => [group >> 8, group & 0xff])
      .join(".");
  }
  return groups.slice(0, 4).join(":");
}

function wrongAnswers() {
  const seen = new Map<string, { count: number; until: number }>();
  const current = (key: string) => {
    const entry = seen.get(key);
    if (!entry || entry.until > Date.now()) {
      return entry;
    }
    seen.delete(key);
    return null;
  };
  return {
    secondsLeft(key: string): number {
      const entry = current(key);
      return entry && entry.count >= MAX_WRONG_ANSWERS
        ? Math.ceil((entry.until - Date.now()) / 1000)
        : 0;
    },
    add(key: string): void {
      const entry = current(key);
      if (entry) {
        entry.count += 1;
        return;
      }
      const [oldest] = seen.keys();
      if (seen.size >= MAX_ADDRESSES && oldest !== undefined) {
        seen.delete(oldest);
      }
      seen.set(key, { count: 1, until: Date.now() + WRONG_ANSWER_WINDOW_MS });
    },
  };
}

const tooManyAnswers = (seconds: number): PreviewGateResponse => ({
  status: 429,
  headers: {
    "Retry-After": String(seconds),
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8",
  },
  body: "Too many wrong passwords. Try again in 15 minutes.",
});

interface GateRequest {
  path: string;
  ip?: string | undefined;
  get(name: string): string | undefined;
}
interface GateResponse {
  status(code: number): GateResponse;
  set(headers: Record<string, string>): GateResponse;
  send(body: string): void;
}

/**
 * `previewGate` as Express middleware, shared by the marketing site and the web app. An address that
 * gives ten wrong passwords gets a 429 to every password for the rest of its 15 minutes.
 */
export function previewGateMiddleware(env: Env = process.env) {
  const wrong = wrongAnswers();
  return (req: GateRequest, res: GateResponse, next: () => void): void => {
    const authorization = req.get("authorization");
    let refusal = previewGate(env, req.path, authorization);
    const isGated = Boolean(env.SITE_PREVIEW_PASSWORD) && !OPEN_PATHS.has(req.path);
    if (isGated && credentialsFrom(authorization)) {
      const key = addressKey(req.ip);
      const seconds = wrong.secondsLeft(key);
      if (seconds > 0) {
        refusal = tooManyAnswers(seconds);
      } else if (refusal) {
        wrong.add(key);
      }
    }
    if (!refusal) {
      next();
      return;
    }
    res.status(refusal.status).set(refusal.headers).send(refusal.body);
  };
}
