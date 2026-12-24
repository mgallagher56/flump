/**
 * Agreeing the terms, on web's terms page and the phone's terms screen: what the person is asked
 * for, and the words. Web draws the same sentences with its links inside them
 * (`TermsAcceptanceScreen`, whose test holds them to these); the phone draws its links under them.
 */
import type { TermsStatusResponse } from "@flump/api-contract";

/** What the screen asks for: agreement to the terms, or only to read a changed privacy notice. */
export type TermsAsk = "agree" | "read-privacy";

/**
 * The terms need agreeing to when the person has never agreed or the terms version is new to them;
 * otherwise only the privacy notice changed, which is shown, never agreed to. While a person who
 * agreed before must agree again, the backend lists the terms in force, so a privacy notice that
 * applies at once never asks them to agree to terms not yet in force. A first-time person is
 * shown the newest terms, the text the terms page carries.
 */
export function termsAsk(status: TermsStatusResponse): TermsAsk {
  return status.firstTime || status.terms.changed ? "agree" : "read-privacy";
}

/** The page heading for this status. */
export function termsHeading(status: TermsStatusResponse): string {
  if (status.firstTime) {
    return "Please read and agree to our terms";
  }
  if (status.terms.changed && status.privacyNotice.changed) {
    return "Our terms and privacy notice have changed";
  }
  if (status.terms.changed) {
    return "Our terms have changed";
  }
  return "Our privacy notice has changed";
}

/** The sentences above the button. `terms` is null when only the privacy notice is new. */
export function termsLines(status: TermsStatusResponse): {
  readonly terms: string | null;
  readonly privacy: string;
  readonly button: string;
} {
  const { terms, privacyNotice } = status;
  const agree = termsAsk(status) === "agree";
  return {
    terms: agree
      ? `Read our terms of use (version ${terms.version}, ${terms.updated}). They are the agreement between you and Flump.`
      : null,
    privacy: `${agree ? "Please also read our" : "Read our"} privacy notice (version ${privacyNotice.version}). It explains what we hold about you and why. You do not need to agree to it.`,
    // Only the privacy notice is new: the agreement recorded is to the terms already agreed to.
    button: agree
      ? "By selecting Agree and continue, you agree to the terms of use."
      : `By selecting Continue, you carry on under the terms of use you agreed to before (version ${terms.version}).`,
  };
}

export const TERMS_BUTTON: Readonly<Record<TermsAsk, string>> = {
  agree: "Agree and continue",
  "read-privacy": "Continue",
};

/** The way out for a person who can still download their data and delete their account. */
export const TERMS_WAY_OUT: Readonly<Record<TermsAsk, string>> = {
  agree:
    "If you do not agree, you cannot use Flump. You can still download your data or delete your account.",
  "read-privacy":
    "If you would rather not continue, you can still download your data or delete your account.",
};

export type TermsAcceptanceError = "changed" | "failed";

export const TERMS_ERRORS: Readonly<Record<TermsAcceptanceError, string>> = {
  changed: "The terms or privacy notice changed while you were reading. Read the new versions.",
  failed: "We could not save that. Try again.",
};

/** Everything web's screen is handed for this status and the last submit's failure. */
export function termsScreenWords(
  status: TermsStatusResponse,
  error: TermsAcceptanceError | null = null,
) {
  const ask = termsAsk(status);
  return {
    ask,
    heading: termsHeading(status),
    button: TERMS_BUTTON[ask],
    wayOut: TERMS_WAY_OUT[ask],
    error: error === null ? null : TERMS_ERRORS[error],
  };
}

/** Phone. Before the versions are read, and when they cannot be. */
export const TERMS_PHONE = {
  heading: "Please check our terms and privacy notice",
  loading: "Loading our terms and privacy notice…",
  loadFailed:
    "We could not load our terms and privacy notice. Check your connection and try again.",
} as const;
