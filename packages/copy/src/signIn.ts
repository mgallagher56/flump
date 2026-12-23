/**
 * Signing in with an emailed code on Flump's own pages: the web page (`/sign-in`) and the phone's
 * screen say the same things. Plain en-GB per docs/copy/COPY-GUIDE.md. No message says whether an
 * address has an account, and none shows WorkOS's own text.
 */
import type { SignInRefusal } from "@flump/api-contract";
import { thisDevice } from "./device.js";

/** What went wrong: the server's refusals, and an address that is not one. */
export type SignInProblem = SignInRefusal | "email";

export const SIGN_IN_CODE = {
  heading: "Sign in to Flump",
  body: "Enter your email and we will send you a code.",
  /** While anyone may join: the same code makes an account. */
  openBody:
    "Enter your email and we will send you a code. If you are new, it creates your account.",
  emailLabel: "Email address",
  send: "Continue",
  or: "or",
  google: "Continue with Google",
  microsoft: "Continue with Microsoft",
  apple: "Continue with Apple",
  otherPage: "Use a passkey or password",
  sentHeading: "Check your email",
  /** After "Send a new code". */
  sentAgain: "Use the code in the newest email. Older ones no longer work here.",
  /** Cloudflare's box is showing, and nothing goes on until the person has used it. */
  checkNeeded: "Finish the check below to carry on.",
  codeLabel: "6-digit code",
  signIn: "Sign in",
  sendAgain: "Send a new code",
  back: "Back",
  changeEmail: "Use a different email",
} as const;

/** "If": it does not say whether there is an account. */
export const signInSentBody = (email: string, where: "browser" | "device"): string =>
  `If ${email} can sign in to Flump, a 6-digit code is on its way. It works for 10 minutes, ${
    where === "browser" ? "in this browser" : `on ${thisDevice()}`
  } only. Never share it with anyone.`;

export const SIGN_IN_PROBLEMS: Record<SignInProblem, string> = {
  email: "Enter an email address, like name@example.com.",
  human_check: "We could not check that you are a person. Try again, or use a passkey or password.",
  code_refused: "That code did not work. Check it, or ask for a new one.",
  too_many: "Too many tries. Wait a few minutes, or use a passkey or password.",
  blocked: "We could not sign you in from here. Try again later.",
  other_page: "Your account signs in another way. Use a passkey or password instead.",
  unavailable: "We could not reach sign-in just now. Try again in a minute.",
};
