/**
 * Whether Flump's own sign-in page is on, and the way to it. Apart from `signIn.server.ts` because
 * the session helpers, the login page and the security headers need only these, and that file loads
 * the backend's address and WorkOS's library.
 */
import { redirectDocument } from "react-router";
import type { SignInEnd } from "~/features/auto-sign-out/signInLimits";
import { signInPathFor } from "./signIn";

/** `OWN_SIGN_IN=true` on this service and the backend. Off, people sign in on WorkOS's page. */
export function isOwnSignInOn(env: Record<string, string | undefined>): boolean {
  return env.OWN_SIGN_IN?.trim().toLowerCase() === "true";
}

/**
 * Off to Flump's own page, to come back to `returnTo` once signed in. A new document, because a
 * security policy belongs to the document and only this page's allows the human check.
 */
export function toSignIn(returnTo: string, why?: SignInEnd | null) {
  return redirectDocument(signInPathFor(returnTo, why));
}
