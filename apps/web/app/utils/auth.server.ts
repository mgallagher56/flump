import { authkitLoader, refreshSession } from "@workos-inc/authkit-react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { isOwnSignInOn, toSignIn } from "~/features/sign-in/signInSwitch.server";
import {
  cookieName,
  readSetCookies,
  recordRefreshedCookies,
} from "~/security/session-cookies.server";
import { standInEndingCookie, standInSession } from "~/services/standInSession.server";
import { hasDevSessionCookie, isDevSessionEnabled } from "~/utils/devSession.server";
import { safeErrorSummary } from "~/utils/safeErrorSummary";
import { applySessionPolicy } from "~/utils/sessionPolicy.server";

/** The only place a dev session token literal lives. Server-only. */
export const DEV_ACCESS_TOKEN = "mock-session-token";
export const DEV_SESSION_USER = { id: "dev_user_123", email: "dev@flump.com" };

/**
 * Mirrors the backend: bypass only when AUTH_DEV_BYPASS=true AND NODE_ENV=development.
 * Throws if the flag is set in production, on Railway or beside a WorkOS key; any other NODE_ENV ignores the flag (fail closed).
 */
export function isDevBypass(env: Record<string, string | undefined>): boolean {
  if (env.AUTH_DEV_BYPASS !== "true") {
    return false;
  }
  if (env.NODE_ENV === "production") {
    throw new Error("AUTH_DEV_BYPASS must not be enabled in production");
  }
  if (env.RAILWAY_ENVIRONMENT) {
    throw new Error("AUTH_DEV_BYPASS is not permitted when RAILWAY_ENVIRONMENT is set");
  }
  if (env.WORKOS_API_KEY) {
    throw new Error("AUTH_DEV_BYPASS must not be combined with WORKOS_API_KEY");
  }
  return env.NODE_ENV === "development";
}

export {
  applySessionPolicy,
  MAX_SESSION_COOKIE_AGE_SECONDS,
  PRODUCTION_SESSION_COOKIE_NAME,
} from "~/utils/sessionPolicy.server";

// Fail at server start (this module is loaded by root.tsx and every loader), not on first auth failure.
isDevBypass(process.env);
isDevSessionEnabled(process.env);
applySessionPolicy(process.env);

export function requireAccessToken(session: { accessToken: string | null }): string {
  if (!session.accessToken) {
    throw redirect("/login");
  }
  return session.accessToken;
}

export function authHeader(session: { accessToken: string | null }): { Authorization: string } {
  return { Authorization: `Bearer ${requireAccessToken(session)}` };
}

type AuthSession = { user: any; accessToken: string | null; headers: unknown };

/**
 * Single-flight per request (E20-N2). Root and child loaders run in parallel and each calls
 * `getAuthSession`; authkit does not memoise, so after the access token expires each would refresh
 * with the same (single-use) refresh token and the loser would destroy the session. The key is the
 * router context, which must be created per request (never a singleton `getLoadContext`), because
 * React Router hands each loader a fresh `Request`.
 * Deferred (un-awaited) `getAuthSession` calls that settle after the response is sent lose their
 * cookie, so always await it in the loader.
 */
const inFlight = new WeakMap<object, Promise<AuthSession>>();

async function loadSession(args: LoaderFunctionArgs | ActionFunctionArgs): Promise<AuthSession> {
  const response = await authkitLoader(
    args,
    async ({ getAccessToken }) => {
      return { accessToken: getAccessToken() };
    },
    { ensureSignedIn: false },
  );

  let data: any;
  if (response && typeof response === "object" && "data" in response) {
    data = (response as any).data;
  } else if (typeof (response as any)?.json === "function") {
    data = await (response as any).json();
  } else {
    data = response;
  }

  const headers = (response as any)?.init?.headers || (response as any)?.headers;
  // Forwarded by the root middleware, once per request.
  recordRefreshedCookies(args.context, headers);

  return {
    user: data?.user || null,
    accessToken: (data?.accessToken as string) || null,
    headers,
  };
}

function loadSessionOnce(args: LoaderFunctionArgs | ActionFunctionArgs): Promise<AuthSession> {
  const key = args.context as object | undefined;
  if (!key || typeof key !== "object") {
    if (process.env.NODE_ENV === "development") {
      console.warn("getAuthSession called without a router context; refresh cookie not forwarded");
    }
    return loadSession(args);
  }
  let pending = inFlight.get(key);
  if (pending === undefined) {
    pending = loadSession(args);
    inFlight.set(key, pending);
    // A rejected attempt (redirect, refresh failure) must not poison later calls.
    pending.catch(() => {
      if (inFlight.get(key) === pending) {
        inFlight.delete(key);
      }
    });
  }
  return pending;
}

export async function getAuthSession(
  args: LoaderFunctionArgs | ActionFunctionArgs,
  options: { ensureSignedIn: boolean } = { ensureSignedIn: true },
) {
  // Test-only cookie session (apps/e2e). Off unless E2E_DEV_SESSION=true on a dev-bypass server.
  if (isDevSessionEnabled(process.env)) {
    if (hasDevSessionCookie(args.request)) {
      return { user: DEV_SESSION_USER, accessToken: DEV_ACCESS_TOKEN, headers: undefined };
    }
    const standIn = await standInSession(args.request, args.url.pathname);
    if (standIn) {
      return standIn;
    }
    if (options.ensureSignedIn) {
      throw redirect("/login");
    }
    return { user: null, accessToken: null, headers: undefined };
  }
  try {
    const session = await loadSessionOnce(args);
    const ending = session.user ? standInEndingCookie(args.request) : null;
    if (ending) {
      // Signed in now: the stand-in must not come back in place of the sign-in page later.
      recordRefreshedCookies(args.context, { "Set-Cookie": ending });
    }
    const standIn = session.user ? null : await standInSession(args.request, args.url.pathname);
    if (standIn) {
      return standIn;
    }
    if (session.user || !options.ensureSignedIn) {
      return { ...session };
    }
    // Flump's own page in place of WorkOS's, coming back to the page asked for.
    if (isOwnSignInOn(process.env)) {
      const { pathname, search } = args.url;
      throw toSignIn(`${pathname}${search}`);
    }
    // No session: nothing was refreshed, so the real ensureSignedIn redirect is safe to run.
    const response = await authkitLoader(args, async () => ({ accessToken: null }), {
      ensureSignedIn: true,
    });
    // authkit redirects when signed out; reaching here means a session appeared, so read it.
    const data = (response as any)?.data ?? response;
    return {
      user: data?.user || null,
      accessToken: (data?.accessToken as string) || null,
      headers: undefined,
    };
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }
    if (error && typeof error === "object" && ("status" in error || "headers" in error)) {
      throw error;
    }
    if (isDevBypass(process.env)) {
      console.warn("authkitLoader failed, using dev bypass session:", safeErrorSummary(error));
      return { user: DEV_SESSION_USER, accessToken: DEV_ACCESS_TOKEN, headers: undefined };
    }
    throw error;
  }
}

/** The request's Cookie header with the cookies set since it arrived in place of its own. */
function withFreshCookies(request: Request, setCookies: Array<string>): Headers {
  const headers = new Headers(request.headers);
  const jar = new Map(
    (headers.get("cookie") ?? "")
      .split(/;\s*/)
      .filter(Boolean)
      .map((cookie) => [cookieName(cookie), cookie]),
  );
  for (const setCookie of setCookies) {
    jar.set(cookieName(setCookie), setCookie.split(";")[0] ?? "");
  }
  headers.set("cookie", [...jar.values()].join("; "));
  return headers;
}

/**
 * Renews the session so its copy of the person's details (their email) is the sign-in provider's
 * own. `session` is what `getAuthSession` gave this request: if that renewed the session already,
 * the request's cookie holds a spent refresh token, so the new cookie is used instead. Never
 * throws: the details then stay out of date only until the access token next runs out.
 */
export async function refreshAuthSession(
  args: ActionFunctionArgs,
  session: Pick<AuthSession, "headers">,
): Promise<void> {
  if (isDevSessionEnabled(process.env) || isDevBypass(process.env)) {
    return;
  }
  try {
    const headers = withFreshCookies(args.request, readSetCookies(session.headers));
    const fresh = await refreshSession(new Request(args.request.url, { headers }));
    recordRefreshedCookies(args.context, fresh.headers);
  } catch (error) {
    console.warn("Session not refreshed after a change:", safeErrorSummary(error));
  }
}

/**
 * authkit only configures its session storage inside `authkitLoader`, so `signOut` as the first
 * request after boot throws "SessionStorage was never configured". Run a no-op loader first,
 * with the Cookie header stripped so it never verifies or refreshes a real session.
 */
export async function ensureSessionStorage(request: Request): Promise<void> {
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  await authkitLoader(
    {
      request: new Request(request.url, { headers }),
      params: {},
      context: {},
    } as LoaderFunctionArgs,
    { ensureSignedIn: false },
  );
}
