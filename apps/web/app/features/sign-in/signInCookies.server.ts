/** The two cookies of Flump's own sign-in. Scripts on the page can read neither. */
import { COOKIES } from "@flump/product";
import { getConfig } from "@workos-inc/authkit-react-router";
import { createCookie } from "react-router";
import { z } from "zod";

const STEP_MAX_AGE_SECONDS = 10 * 60;
const DEVICE_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

function isHttps(request: Request): boolean {
  return (
    new URL(request.url).protocol === "https:" ||
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https"
  );
}

function options(request: Request, maxAge: number) {
  return {
    httpOnly: true,
    maxAge,
    path: "/",
    sameSite: "lax",
    secure: isHttps(request),
  } as const;
}

/** `__Host-`: no other flump.io site can set it. A browser takes that name over https only. */
const cookieName = (request: Request, name: string) =>
  `${isHttps(request) ? "__Host-" : ""}${name}`;

/**
 * Between asking for a code and typing it: the backend's ticket for that code. The code works only
 * with that ticket, so only in this browser. Signed, not sealed: the address in it is the one this
 * person typed.
 */
const stepCookie = (request: Request) =>
  createCookie(cookieName(request, COOKIES.signIn), {
    ...options(request, STEP_MAX_AGE_SECONDS),
    secrets: [getConfig("cookiePassword")],
  });

const SignInStep = z.object({
  email: z.string(),
  ticket: z.string(),
  returnTo: z.string(),
  /** A code was asked for this address just before. */
  isSentAgain: z.boolean(),
  /** Checked here too: a cookie's Max-Age only asks the browser to forget it. */
  expires: z.number(),
});
export type SignInStep = Omit<z.infer<typeof SignInStep>, "expires">;

export async function readStep(request: Request): Promise<z.infer<typeof SignInStep> | null> {
  const value: unknown = await stepCookie(request).parse(request.headers.get("Cookie"));
  const step = SignInStep.safeParse(value);
  return step.success && Date.now() < step.data.expires ? step.data : null;
}

export const writeStep = (request: Request, step: SignInStep) =>
  stepCookie(request).serialize({ ...step, expires: Date.now() + STEP_MAX_AGE_SECONDS * 1000 });

export const clearStep = (request: Request) => stepCookie(request).serialize("", { maxAge: 0 });

/**
 * What the backend gave this browser when someone last signed in on it, sent with its next request
 * for a code so that a stranger asking for codes to the same address cannot use up this person's.
 * It signs nobody in and only the backend can read it, so it outlives signing out. Deleting the
 * account removes it here; a copy on another browser stops working by itself.
 */
const deviceCookie = (request: Request) =>
  createCookie(cookieName(request, COOKIES.signInDevice), options(request, DEVICE_MAX_AGE_SECONDS));

export async function readDevice(request: Request): Promise<string | undefined> {
  const value: unknown = await deviceCookie(request).parse(request.headers.get("Cookie"));
  return z.string().min(1).max(1024).safeParse(value).data;
}

export const writeDevice = (request: Request, device: string) =>
  deviceCookie(request).serialize(device);

export const clearDevice = (request: Request) => deviceCookie(request).serialize("", { maxAge: 0 });
