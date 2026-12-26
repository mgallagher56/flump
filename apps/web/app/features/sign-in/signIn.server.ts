/**
 * Flump's own sign-in page, with WorkOS behind it. Asking for a code and checking one both go
 * through Flump's backend (modules/sign-in), as they do for the phone app, so every limit and check
 * is in one place. This server holds the step between the two in a cookie, and makes the session.
 * Nothing here logs an address, a code, a ticket or a token.
 */
import { BackendError, callBackend } from "@flump/api-client";
import type { ContractSchema } from "@flump/api-client";
import {
  CheckSignInCodeResponse,
  SendSignInCodeRequest,
  SendSignInCodeResponse,
  SIGN_IN_PROVIDERS,
  SIGN_IN_REFUSALS,
} from "@flump/api-contract";
import type { CheckSignInCodeRequest, SignInProvider } from "@flump/api-contract";
import type { SignInProblem } from "@flump/copy/signIn";
import { getSignInUrl, saveSession } from "@workos-inc/authkit-react-router";
import { apiConfig } from "~/config.server";
import { startWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { sessionPresenceCookie } from "~/security/session-cookies.server";
import { CLIENT_IP_HEADER, signedClientIpHeaders } from "~/services/client-ip.server";
import { ensureSessionStorage } from "~/utils/auth.server";
import { legacySessionCookieClear } from "~/utils/sessionPolicy.server";
import { withoutAdvert } from "./advertReturn";
import { returnPathOr, signInPathFor } from "./signIn";
import { clearStep, readDevice, readStep, writeDevice, writeStep } from "./signInCookies.server";

/** The backend would count this person under this server's own address, along with everyone else. */
class NoClientAddress extends Error {
  override readonly name = "NoClientAddress";
}

/** Behind Flump's proxy there is always an address. On a developer's machine there is no proxy. */
function signedAddress(request: Request): Record<string, string> {
  const headers = signedClientIpHeaders(request);
  if (!headers[CLIENT_IP_HEADER] && process.env.RAILWAY_ENVIRONMENT) {
    throw new NoClientAddress();
  }
  return headers;
}

function problemFrom(error: unknown): SignInProblem {
  if (error instanceof NoClientAddress) {
    console.error("sign-in: no signed client address: check the proxy and WEB_CLIENT_IP_HMAC_KEY");
    return "unavailable";
  }
  if (!(error instanceof BackendError)) {
    throw error;
  }
  return SIGN_IN_REFUSALS.find((refusal) => refusal === error.code) ?? "unavailable";
}

/** The person's own address, signed, and their browser: the backend's limits judge these. */
async function ask<T>(request: Request, path: string, body: object, schema: ContractSchema<T>) {
  const address = signedAddress(request);
  const { data } = await callBackend(
    {
      baseUrl: apiConfig.apiBaseUrl,
      fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
      headers: () =>
        withRequestIdHeader({
          ...address,
          "User-Agent": request.headers.get("User-Agent") ?? "",
        }),
    },
    path,
    { method: "POST", body, schema, signal: request.signal, idempotencyKey: false },
  );
  return data;
}

/** Where to go next and the cookies to set, or what went wrong. */
type Result =
  | { ok: true; next: string; cookies: Array<string> }
  | { ok: false; problem: SignInProblem };

export async function sendCode(
  request: Request,
  input: { email: string; humanCheck: string; returnTo: string },
): Promise<Result> {
  const email = SendSignInCodeRequest.shape.email.safeParse(input.email.trim());
  if (!email.success) {
    return { ok: false, problem: "email" };
  }
  const humanCheck = SendSignInCodeRequest.shape.humanCheck.safeParse(input.humanCheck);
  if (!humanCheck.success) {
    return { ok: false, problem: "human_check" };
  }
  const device = await readDevice(request);
  const last = await readStep(request);
  const body: SendSignInCodeRequest = {
    email: email.data,
    humanCheck: humanCheck.data,
    ...(device && { device }),
  };
  try {
    const { ticket } = await ask(request, "/sign-in/code", body, SendSignInCodeResponse);
    const step = {
      email: email.data,
      ticket,
      returnTo: withoutAdvert(returnPathOr(input.returnTo)),
      isSentAgain: last?.email === email.data,
    };
    return {
      ok: true,
      next: signInPathFor(input.returnTo),
      cookies: [await writeStep(request, step)],
    };
  } catch (error) {
    return { ok: false, problem: problemFrom(error) };
  }
}

type SessionUser = Parameters<typeof saveSession>[0]["user"];

/** WorkOS's user as authkit keeps it in the session cookie: every field it names, no more. */
const sessionUser = (user: CheckSignInCodeResponse["user"]): SessionUser => ({
  object: user.object,
  id: user.id,
  email: user.email,
  emailVerified: user.emailVerified,
  profilePictureUrl: user.profilePictureUrl,
  firstName: user.firstName,
  lastName: user.lastName,
  lastSignInAt: user.lastSignInAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  externalId: user.externalId,
  locale: null,
  metadata: {},
});

/** `returnTo` is the page's own, which can be newer than the one the code was asked for from. */
export async function checkCode(
  request: Request,
  typed: string,
  returnTo: string,
): Promise<Result> {
  const step = await readStep(request);
  const code = typed.replaceAll(/\s/g, "");
  if (!step || !/^\d{6}$/.test(code)) {
    return { ok: false, problem: "code_refused" };
  }
  const body: CheckSignInCodeRequest = { ticket: step.ticket, code };
  try {
    const signedIn = await ask(request, "/sign-in/session", body, CheckSignInCodeResponse);
    await ensureSessionStorage(request);
    const { headers } = await saveSession(
      {
        accessToken: signedIn.accessToken,
        refreshToken: signedIn.refreshToken,
        user: sessionUser(signedIn.user),
        headers: {},
      },
      request,
    );
    const legacy = legacySessionCookieClear(process.env);
    return {
      ok: true,
      next: returnPathOr(returnTo),
      cookies: [
        headers["Set-Cookie"] ?? "",
        sessionPresenceCookie(request),
        ...(await startWebSignIn(request, {
          userId: signedIn.user.id,
          accessToken: signedIn.accessToken,
        })),
        await clearStep(request),
        await writeDevice(request, signedIn.device),
        ...(legacy ? [legacy] : []),
      ],
    };
  } catch (error) {
    return { ok: false, problem: problemFrom(error) };
  }
}

/** authkit's own address, with its PKCE cookie, pointed straight at one company's sign-in. */
export async function providerSignIn(request: Request, provider: SignInProvider, returnTo: string) {
  const { url, headers } = await getSignInUrl(returnPathOr(returnTo), request);
  const direct = new URL(url);
  direct.searchParams.set("provider", SIGN_IN_PROVIDERS[provider]);
  // It picks a tab of WorkOS's own page, and WorkOS refuses it on a link that skips that page.
  direct.searchParams.delete("screen_hint");
  return { url: direct.toString(), headers };
}
