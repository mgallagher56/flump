import { COOKIES } from "@flump/product";
import { createCookie } from "react-router";
import { z } from "zod";
import { cookieName, isHttpsRequest, sessionCookieNames } from "~/security/session-cookies.server";
import { MAX_SESSION_COOKIE_AGE_SECONDS } from "~/utils/sessionPolicy.server";
import { LONGEST_MS, TELL_EVERY_MS, UNUSED_MS } from "./signInLimits";
import type { SignInEnd, SignInLeft, WebSignInState } from "./signInLimits";

const WebSignIn = z.object({
  userId: z.string().min(1),
  sessionId: z.string().min(1),
  startedAt: z.number(),
  usedAt: z.number(),
  isKept: z.boolean(),
});
export type WebSignIn = z.infer<typeof WebSignIn>;

function signedCookie(request: Request, secret: string) {
  const secure = isHttpsRequest(request);
  return createCookie(`${secure ? "__Host-" : ""}${COOKIES.webSignIn}`, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure,
    secrets: [secret],
  });
}

const cookieSecret = () => process.env.WORKOS_COOKIE_PASSWORD;

export async function readWebSignIn(
  request: Request,
  cookies = request.headers.get("Cookie"),
): Promise<WebSignIn | null> {
  const secret = cookieSecret();
  if (!secret) {
    return null;
  }
  const value: unknown = await signedCookie(request, secret).parse(cookies);
  return WebSignIn.safeParse(value).data ?? null;
}

export function writeWebSignIn(request: Request, signIn: WebSignIn): Promise<string> {
  const secret = cookieSecret();
  if (!secret) {
    throw new Error("WORKOS_COOKIE_PASSWORD is not set");
  }
  return signedCookie(request, secret).serialize(signIn, {
    maxAge: signIn.isKept ? MAX_SESSION_COOKIE_AGE_SECONDS : undefined,
  });
}

const hasOpenTab = (request: Request) =>
  (request.headers.get("Cookie") ?? "").split(/;\s*/).includes(`${COOKIES.openTab}=1`);

export const openTabCookie = (request: Request) =>
  `${COOKIES.openTab}=1; Path=/; SameSite=Lax${isHttpsRequest(request) ? "; Secure" : ""}`;

function sessionIdOf(accessToken: string): string {
  const payload: unknown = JSON.parse(
    Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString(),
  );
  return z.object({ sid: z.string().min(1) }).parse(payload).sid;
}

export async function startWebSignIn(
  request: Request,
  { userId, accessToken }: { userId: string; accessToken: string },
): Promise<Array<string>> {
  const last = await readWebSignIn(request);
  const now = Date.now();
  const signIn = {
    userId,
    sessionId: sessionIdOf(accessToken),
    startedAt: now,
    usedAt: now,
    isKept: last?.userId === userId && last.isKept,
  };
  return [await writeWebSignIn(request, signIn), openTabCookie(request)];
}

function endOf(
  signIn: WebSignIn,
  { isOpen, now }: { isOpen: boolean; now: number },
): SignInEnd | null {
  if (signIn.isKept) {
    return null;
  }
  if (now - signIn.startedAt >= LONGEST_MS) {
    return "longest";
  }
  if (now - signIn.usedAt >= UNUSED_MS + TELL_EVERY_MS) {
    return "unused";
  }
  return isOpen ? null : "closed";
}

export const stateOf = (signIn: WebSignIn, now = Date.now()): WebSignInState => ({
  isKept: signIn.isKept,
  endsInMs: Math.max(0, signIn.startedAt + LONGEST_MS - now),
});

export function leftOf(
  signIn: WebSignIn,
  why: SignInEnd | null,
  now = Date.now(),
): SignInLeft | null {
  const usedAgoMs = now - signIn.usedAt;
  const endsInMs = signIn.startedAt + LONGEST_MS - now;
  const isOver = usedAgoMs >= UNUSED_MS - TELL_EVERY_MS || endsInMs <= TELL_EVERY_MS;
  return why === "closed" || isOver ? null : { usedAgoMs, endsInMs };
}

type Checked =
  | { ended: true; why: SignInEnd | null }
  | { ended: false; signIn: WebSignIn; cookies: Array<string> };

export async function checkWebSignIn(
  request: Request,
  { userId, sessionId }: { userId: string; sessionId: string | null },
): Promise<Checked> {
  const signIn = await readWebSignIn(request);
  if (!signIn || signIn.userId !== userId || signIn.sessionId !== sessionId) {
    return { ended: true, why: null };
  }
  const now = Date.now();
  const why = endOf(signIn, { isOpen: hasOpenTab(request), now });
  if (why) {
    return { ended: true, why };
  }
  const isPageOpened = request.headers.get("Sec-Fetch-Dest") === "document";
  if (signIn.isKept || !isPageOpened || now - signIn.usedAt < TELL_EVERY_MS) {
    return { ended: false, signIn, cookies: [] };
  }
  const used = { ...signIn, usedAt: now };
  return { ended: false, signIn: used, cookies: [await writeWebSignIn(request, used)] };
}

const LIFETIME = /;\s*(?:max-age|expires)=[^;]*/gi;
const IS_REMOVAL = /^[^=]*=(?:;|$)|;\s*max-age=0\b/i;

export async function withSignInLifetimes(request: Request, response: Response): Promise<Response> {
  const cookies = response.headers.getSetCookie();
  const names = sessionCookieNames();
  const isLasting = (cookie: string) => names.has(cookieName(cookie)) && !IS_REMOVAL.test(cookie);
  if (!cookies.some(isLasting)) {
    return response;
  }
  const written = await readWebSignIn(
    request,
    cookies.map((cookie) => cookie.split(";")[0]).join("; "),
  );
  if ((written ?? (await readWebSignIn(request)))?.isKept) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.delete("Set-Cookie");
  for (const cookie of cookies) {
    headers.append("Set-Cookie", isLasting(cookie) ? cookie.replaceAll(LIFETIME, "") : cookie);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
