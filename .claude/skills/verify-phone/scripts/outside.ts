/**
 * The companies outside Flump, for one verify-phone run: WorkOS (sign-in) and Resend (email). The
 * app, the backend and the database are the real ones; only these two are stood in for. It also
 * gives journeys a read-only view of what the backend holds and what was emailed. Listens on this
 * computer only. The signing key and every token live in memory.
 */
import { createHash, randomInt, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  newSigningKey,
  opaque,
  publicJwk,
  signJwt,
} from "../../../../apps/mobile/e2e/fixture-server/tokens";
import { requireEnv } from "../../verify-flump/scripts/env.ts";
import { isPersonKey, PEOPLE } from "./people.ts";
import type { PersonKey } from "./people.ts";

const port = Number(requireEnv("OUTSIDE_PORT"));
const clientId = requireEnv("WORKOS_CLIENT_ID");
const apiKey = requireEnv("WORKOS_API_KEY");
const backendUrl = requireEnv("BACKEND_URL");
const evidenceDir = requireEnv("EVIDENCE_DIR");

const REDIRECT_URI = "flump://auth/callback";
const ACCESS_SECONDS = 300;
const CODE_MS = 10 * 60_000;

interface Session {
  id: string;
  person: PersonKey;
  signedInAt: number;
  revoked: boolean;
}
interface Mail {
  to: string;
  subject: string;
  text: string;
  /** The six digits in it, when it carries a code. */
  code: string | null;
}

const key = newSigningKey();
const emails = new Map<PersonKey, string>(
  Object.entries(PEOPLE).flatMap(([k, p]) => (isPersonKey(k) ? [[k, p.email] as const] : [])),
);
const signInCodes = new Map<string, { person: PersonKey; challenge: string; at: number }>();
const sessions = new Map<string, Session>();
const refreshTokens = new Map<string, Session>();
const emailChanges = new Map<PersonKey, { to: string; code: string }>();
const mail: Array<Mail> = [];

const seconds = () => Math.floor(Date.now() / 1000);
const refused = (error: string, status = 400) => Response.json({ error, code: error }, { status });

function workosUser(person: PersonKey) {
  const { id, firstName } = PEOPLE[person];
  const at = "2024-01-01T00:00:00.000Z";
  return {
    object: "user",
    id,
    email: emails.get(person),
    email_verified: true,
    first_name: firstName,
    last_name: null,
    profile_picture_url: null,
    last_sign_in_at: null,
    locale: null,
    external_id: null,
    metadata: {},
    created_at: at,
    updated_at: at,
  };
}

function accessToken(person: PersonKey, sessionId: string, signedInAt: number): string {
  return signJwt(key, {
    iss: `https://api.workos.com/user_management/${clientId}`,
    sub: PEOPLE[person].id,
    sid: sessionId,
    client_id: clientId,
    auth_time: signedInAt,
    iat: seconds(),
    exp: seconds() + ACCESS_SECONDS,
  });
}

function newSession(person: PersonKey): Session {
  const session = { id: `session_${opaque(12)}`, person, signedInAt: seconds(), revoked: false };
  sessions.set(session.id, session);
  return session;
}

function tokensFor(session: Session): Response {
  const refreshToken = opaque();
  refreshTokens.set(refreshToken, session);
  return Response.json({
    user: workosUser(session.person),
    access_token: accessToken(session.person, session.id, session.signedInAt),
    refresh_token: refreshToken,
    authentication_method: "MagicAuth",
  });
}

/** WorkOS's sign-in page. It asks who you are instead of asking for a password. */
function signInPage(url: URL): Response {
  const q = url.searchParams;
  if (
    q.get("client_id") !== clientId ||
    q.get("redirect_uri") !== REDIRECT_URI ||
    q.get("response_type") !== "code" ||
    q.get("code_challenge_method") !== "S256" ||
    !/^[\w-]{43}$/.test(q.get("code_challenge") ?? "") ||
    !q.get("state")
  ) {
    return refused("invalid_request");
  }
  const person = q.get("as") ?? "";
  if (isPersonKey(person)) {
    const code = opaque();
    signInCodes.set(code, { person, challenge: q.get("code_challenge") ?? "", at: Date.now() });
    const back = new URL(REDIRECT_URI);
    back.searchParams.set("state", q.get("state") ?? "");
    back.searchParams.set("code", code);
    return new Response(null, { status: 302, headers: { location: back.toString() } });
  }
  const links = (["alex", "sam"] as const).map((who) => {
    const to = new URL(url);
    to.searchParams.set("as", who);
    const href = `${to.pathname}${to.search}`.replaceAll("&", "&amp;");
    return `<p><a href="${href}">Continue as ${PEOPLE[who].firstName}</a></p>`;
  });
  return new Response(
    `<!doctype html><html lang="en-GB"><meta name="viewport" content="width=device-width"><title>Test sign-in</title><body style="font:24px system-ui;margin:48px 24px"><h1>Test sign-in</h1>${links.join("")}</body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

async function fields(req: Request): Promise<Record<string, string>> {
  const text = await req.text();
  const entries = (req.headers.get("content-type") ?? "").includes("json")
    ? Object.entries(JSON.parse(text || "{}") as object)
    : [...new URLSearchParams(text)];
  return Object.fromEntries(entries.map(([name, value]) => [name, String(value)]));
}

/** The app is a public client: a sign-in code with its PKCE verifier, or a refresh token. */
function authenticate(body: Record<string, string>): Response {
  // The app must never hold a secret: one here means it was shipped in the bundle.
  if (body.client_id !== clientId || body.client_secret !== undefined) {
    return refused("invalid_client");
  }
  if (body.grant_type === "authorization_code") {
    const pending = signInCodes.get(body.code ?? "");
    signInCodes.delete(body.code ?? "");
    const challenge = createHash("sha256")
      .update(body.code_verifier ?? "")
      .digest("base64url");
    return pending && Date.now() - pending.at < CODE_MS && pending.challenge === challenge
      ? tokensFor(newSession(pending.person))
      : refused("invalid_grant");
  }
  const session = refreshTokens.get(body.refresh_token ?? "");
  // An app stopped mid-refresh may send the same one again, which WorkOS allows for a short while.
  return body.grant_type === "refresh_token" && session && !session.revoked
    ? tokensFor(session)
    : refused("invalid_grant");
}

/** WorkOS's server API, which only the backend calls, with the run's own key. */
async function workosApi(req: Request, path: string): Promise<Response> {
  if (req.headers.get("authorization") !== `Bearer ${apiKey}`) {
    return refused("unauthorized", 401);
  }
  if (req.method === "POST" && path === "/user_management/sessions/revoke") {
    const session = sessions.get((await fields(req)).session_id ?? "");
    if (!session) {
      return refused("entity_not_found", 404);
    }
    session.revoked = true;
    return Response.json({ id: session.id, status: "revoked" });
  }
  const [, id, rest] = /^\/user_management\/users\/([^/]+)(\/.*)?$/.exec(path) ?? [];
  const person = Object.keys(PEOPLE)
    .filter(isPersonKey)
    .find((k) => PEOPLE[k].id === id);
  if (!person) {
    return refused("entity_not_found", 404);
  }
  if (rest === undefined && (req.method === "GET" || req.method === "PUT")) {
    return Response.json(workosUser(person));
  }
  if (req.method === "POST" && rest === "/email_change/send") {
    const to = (await fields(req)).new_email ?? "";
    if ([...emails.values()].includes(to)) {
      return refused("email_not_available", 422);
    }
    const code = String(randomInt(100_000, 1_000_000));
    emailChanges.set(person, { to, code });
    mail.push({ to, subject: "Confirm your new email", text: `Your code is ${code}`, code });
    return Response.json({ expires_at: new Date(Date.now() + CODE_MS).toISOString() });
  }
  if (req.method === "POST" && rest === "/email_change/confirm") {
    const change = emailChanges.get(person);
    if (!change || (await fields(req)).code !== change.code) {
      return refused("invalid_code", 422);
    }
    emailChanges.delete(person);
    emails.set(person, change.to);
    return Response.json({ user: workosUser(person) });
  }
  return refused("not_found", 404);
}

async function sendEmail(req: Request): Promise<Response> {
  const body = (await req.json()) as { to: Array<string>; subject: string; text: string };
  mail.push({ to: body.to[0] ?? "", subject: body.subject, text: body.text, code: null });
  return Response.json({ id: randomUUID() });
}

/**
 * For journeys and the seeder only.
 * - `GET /verify/as/<person>/<path>`: the backend's answer to that person's own GET.
 * - `GET /verify/inbox/<address>`: what was emailed there, oldest first.
 * `?save=<name>` also keeps the answer as `<name>.json` in the evidence folder.
 * - `POST /verify/token/<person>`: a token for the seeder.
 */
async function verifyApi(req: Request, url: URL): Promise<Response> {
  const [, , kind, who = "", ...rest] = url.pathname.split("/");
  const save = url.searchParams.get("save");
  let answer: unknown;
  if (req.method === "GET" && kind === "inbox") {
    const address = decodeURIComponent(who);
    answer = mail.filter((m) => m.to === address);
  } else if (isPersonKey(who) && req.method === "POST" && kind === "token") {
    return Response.json({ token: accessToken(who, newSession(who).id, seconds()) });
  } else if (isPersonKey(who) && req.method === "GET" && kind === "as") {
    const read = await fetch(`${backendUrl}/v1/${rest.join("/")}`, {
      headers: { authorization: `Bearer ${accessToken(who, newSession(who).id, seconds())}` },
    });
    answer = { status: read.status, body: (await read.json()) as unknown };
  } else {
    return refused("not_found", 404);
  }
  if (save && /^[a-z0-9-]+$/.test(save)) {
    const folder = join(evidenceDir, url.searchParams.get("in") ?? "read-backs");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${save}.json`), `${JSON.stringify(answer, null, 2)}\n`);
  }
  return Response.json(answer);
}

Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    // Paths only: an address here can carry a code or a state.
    console.log(`${req.method} ${path}`);
    if (path === "/health") {
      return new Response("ok");
    }
    if (path.startsWith("/verify/")) {
      return verifyApi(req, url);
    }
    if (path === "/user_management/authorize") {
      return signInPage(url);
    }
    if (path === "/user_management/authenticate") {
      return authenticate(await fields(req));
    }
    if (path === `/sso/jwks/${clientId}`) {
      return Response.json({ keys: [publicJwk(key)] });
    }
    return req.method === "POST" && path === "/emails" ? sendEmail(req) : workosApi(req, path);
  },
});
console.log(`outside services on http://127.0.0.1:${port}`);
