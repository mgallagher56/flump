import { z } from "zod";
import { BetaInviteToken } from "./beta.js";

/**
 * Signing in with an emailed code on Flump's own pages (`OWN_SIGN_IN`). WorkOS still holds the
 * accounts, makes and emails the codes and issues the tokens. Both calls are public, since nobody is
 * signed in yet; docs/security/own-sign-in.md lists what protects them.
 */

/** GET /sign-in: whether this server signs people in itself. The phone app reads it. */
export const SignInModeResponse = z.strictObject({
  on: z.boolean(),
  /** Anyone may join, so a code also makes an account. */
  isOpen: z.boolean(),
  /** The web page that shows Cloudflare's human check, for the phone's web view. Null when off. */
  checkUrl: z.url().nullable(),
});
export type SignInModeResponse = z.infer<typeof SignInModeResponse>;

/** POST /sign-in/code. */
export const SendSignInCodeRequest = z.strictObject({
  email: z.email().max(254),
  /** Cloudflare Turnstile's answer from the page. Works once. */
  humanCheck: z.string().min(1).max(2048),
  /** The beta invite link's token, while Flump is invite-only. */
  invite: BetaInviteToken.optional(),
  /** `device` from this browser's or phone's last sign-in. */
  device: z.string().min(1).max(1024).optional(),
});
export type SendSignInCodeRequest = z.infer<typeof SendSignInCodeRequest>;

/** Always a ticket, whether or not a code was sent: the answer says nothing about the account. */
export const SendSignInCodeResponse = z.strictObject({ ticket: z.string() });
export type SendSignInCodeResponse = z.infer<typeof SendSignInCodeResponse>;

/** POST /sign-in/session. */
export const CheckSignInCodeRequest = z.strictObject({
  ticket: z.string().min(1).max(1024),
  code: z.string().regex(/^\d{6}$/),
});
export type CheckSignInCodeRequest = z.infer<typeof CheckSignInCodeRequest>;

/** WorkOS's user, for the web's session cookie. The phone does not read it. */
const SignInUser = z.strictObject({
  object: z.literal("user"),
  id: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  profilePictureUrl: z.string().nullable(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  lastSignInAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  externalId: z.string().nullable(),
});

export const CheckSignInCodeResponse = z.strictObject({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: SignInUser,
  /**
   * For the browser or phone to keep and send with its next request for a code. It signs nobody in:
   * it gives that browser its own allowance of codes for that address.
   */
  device: z.string(),
});
export type CheckSignInCodeResponse = z.infer<typeof CheckSignInCodeResponse>;

/** `code` in the error body of either call. */
export const SIGN_IN_REFUSALS = [
  "human_check",
  "code_refused",
  "too_many",
  "blocked",
  "other_page",
  "unavailable",
] as const;
export type SignInRefusal = (typeof SIGN_IN_REFUSALS)[number];

/** What the check page (`checkUrl`) posts to the phone's web view, as JSON. */
export const HumanCheckMessage = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("asking") }),
  z.strictObject({ state: z.literal("answered"), token: z.string().min(1).max(2048) }),
  z.strictObject({ state: z.literal("failed") }),
  /** Cloudflare drew a box the person has to use: only now is the web view shown. */
  z.strictObject({ state: z.literal("interactive") }),
]);
export type HumanCheckMessage = z.infer<typeof HumanCheckMessage>;
