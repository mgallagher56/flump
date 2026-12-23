import type { ErrorCode } from "@flump/api-contract";
import { RECENT_LOGIN } from "./conflict.js";

/** Changing the email a person signs in with, from Profile on web and the phone. */
export const EMAIL_CHANGE = {
  open: "Change email",
  title: "Change your email",
  newEmail: "New email address",
  newEmailHint: "We email a code to this address, to check that it is yours.",
  newEmailInvalid: "Enter a full email address, such as name@example.com.",
  signInNote:
    "After the change, you sign in with the new address. If you use Google, Apple or Microsoft to sign in, their account must have the new address too.",
  send: "Send code",
  code: "Code from the email",
  codeHint: "It can take a minute to arrive. Check your junk folder too.",
  codeMissing: "Enter the code from the email.",
  confirm: "Change email",
  startAgain: "Use another address",
  cancel: "Cancel",
  done: "Email changed",
  signedInAgain: 'You signed in again. Select "Send code" to carry on.',
  offline: "Changing your email needs a connection.",
} as const;

/** Where the code went, above the box for it. */
export const codeSentTo = (address: string): string => `We sent a code to ${address}.`;

/** Phone. The page's last words, in place of web's toast. */
export const changedTo = (address: string): string =>
  `Your email has changed. You now sign in with ${address}.`;

/** Phone. Leaves the page after the change. */
export const BACK_TO_PROFILE = "Back to Profile";

/** Which half of the change went wrong: asking for the code, or using it. */
export type EmailChangeStep = "start" | "confirm";

const FAILED: Readonly<Record<EmailChangeStep, string>> = {
  start: "We could not send the code. Your email has not changed. Try again in a few minutes.",
  // The answer can be lost after the change is made, so this never says that nothing changed.
  confirm:
    "We could not tell whether your email changed. Check the address in your profile before you try again.",
};

/** What stopped a change, as the person is told about it. */
export type EmailChangeProblem =
  | "unchanged"
  | "refused"
  | "codeRefused"
  | "needsSupport"
  | "recentLogin"
  | "rateLimited"
  | "failed";

const PROBLEM_BY_CODE = new Map<string, EmailChangeProblem>(
  Object.entries({
    email_unchanged: "unchanged",
    email_change_refused: "refused",
    // The address passed the form's own check but not the server's.
    validation_failed: "refused",
    email_change_code_refused: "codeRefused",
    email_change_needs_support: "needsSupport",
    recent_login_required: "recentLogin",
    rate_limited: "rateLimited",
  } satisfies Partial<Record<ErrorCode | "recent_login_required", EmailChangeProblem>>),
);

/** From the error code Flump answered with. `failed` for any other, or no answer at all. */
export const emailChangeProblem = (code: string | undefined): EmailChangeProblem =>
  PROBLEM_BY_CODE.get(code ?? "") ?? "failed";

/** What the person is told, by what stopped the change. */
export function emailChangeError(step: EmailChangeStep, problem: EmailChangeProblem): string {
  switch (problem) {
    case "unchanged":
      return "You already sign in with that address. Enter a different one.";
    case "refused":
      return "That address cannot be used. Check it, or try another.";
    case "codeRefused":
      return "That code did not work. Check it, or go back and ask for a new one.";
    case "needsSupport":
      return "Your invitation to Flump is tied to your email address, so we need to change it for you. Use Send feedback to ask us.";
    case "recentLogin":
      return RECENT_LOGIN;
    case "rateLimited":
      return "You have tried this a few times in a short while. Wait a little, then try again.";
    case "failed":
      return FAILED[step];
  }
}

/** Whether what was typed looks like an address. The server and the emailed code decide the rest. */
export const looksLikeEmail = (typed: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.trim());
