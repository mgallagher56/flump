import { signOut } from "@workos-inc/authkit-react-router";
import type { ActionFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { readWebSignIn, writeWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { signInAgainCookie } from "~/features/settings/sign-in-again-cookie.server";
import { isAllowedReturnPath } from "~/features/sign-in/returnPaths";
import { appendSessionClearCookies } from "~/security/session-cookies.server";
import { ensureSessionStorage } from "~/utils/auth.server";
import { isDevSessionEnabled } from "~/utils/devSession.server";
import { getMarketingUrl } from "~/utils/marketingUrl";
import { safeErrorSummary } from "~/utils/safeErrorSummary";
import { hasSealedSession } from "~/utils/sessionCookie.server";

/**
 * The app's own origin, from configuration (WORKOS_REDIRECT_URI is required, https, in
 * production), never from request headers such as X-Forwarded-Host. Null when unset.
 */
const configuredAppOrigin = (): string | null => {
  try {
    return new URL(process.env.WORKOS_REDIRECT_URI ?? "").origin;
  } catch {
    return null;
  }
};

/**
 * Where the browser ends up. Normally the marketing site; for the "Sign in again" flow (a
 * destructive action needs a recent sign-in) the app's own /login with one of the allowed return
 * paths, so the person signs in afresh and lands back where they were. WorkOS returns people only
 * to an address on its list, compared whole, and sends any other to its default. So it is given the
 * bare app address, and the home page goes on to /login from the cookie set here. The record that
 * says this browser stays signed in is kept too, for the same person to find it on.
 */
const destination = async (request: Request, next: FormDataEntryValue | null) => {
  if (!isAllowedReturnPath(next)) {
    const home = getMarketingUrl(request.url);
    return { here: home, afterWorkOs: home, wayBack: [], kept: [] };
  }
  const origin = configuredAppOrigin() ?? "";
  const signIn = await readWebSignIn(request);
  return {
    here: `${origin}/login?returnTo=${encodeURIComponent(next)}`,
    afterWorkOs: origin,
    wayBack: [signInAgainCookie(request, next)],
    kept: signIn?.isKept ? [await writeWebSignIn(request, signIn)] : [],
  };
};

const readNext = async (request: Request): Promise<FormDataEntryValue | null> => {
  try {
    return (await request.formData()).get("next");
  } catch {
    return null;
  }
};

const handleSignOut = async (request: Request, next: FormDataEntryValue | null = null) => {
  const { here, afterWorkOs, wayBack, kept } = await destination(request, next);

  // Every path clears the same cookie set as the account-delete action (`sessionClearCookies`).
  // Logout must never 500: with no sealed session cookie (authkit's signOut would crash on it),
  // or if signOut itself fails, still send the browser home with every session cookie cleared.
  // Nothing here reads or refreshes the session, so no refreshed cookie can resurrect it.
  const cleared = (headers: Headers, cookies: Array<string>) => {
    for (const cookie of [...cookies, ...kept]) {
      headers.append("Set-Cookie", cookie);
    }
    return appendSessionClearCookies(headers, request);
  };
  const clearedRedirect = () =>
    new Response(null, { status: 302, headers: cleared(new Headers({ Location: here }), []) });

  // Test-only: the dev session has no WorkOS session to end.
  if (isDevSessionEnabled(process.env)) {
    return clearedRedirect();
  }

  await ensureSessionStorage(request);
  if (!(await hasSealedSession(request))) {
    return clearedRedirect();
  }

  let response: unknown;
  try {
    response = await signOut(request, { returnTo: afterWorkOs || undefined });
  } catch (error) {
    console.warn("logout: signOut failed, clearing cookies locally:", safeErrorSummary(error));
    return clearedRedirect();
  }

  if (response instanceof Response) {
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: cleared(new Headers(response.headers), wayBack),
    });
  }

  return response;
};

// GET must never sign out or set cookies (logout CSRF); sign-out is POST-only.
export const loader = async () => redirect("/");

export const action = async ({ request }: ActionFunctionArgs) => {
  return handleSignOut(request, await readNext(request));
};

export default function LogoutIndex() {
  return null;
}
