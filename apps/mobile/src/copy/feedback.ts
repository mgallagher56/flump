/**
 * "Send feedback" words (spec 11 Dec 2026, Phone), copied from web's `SendFeedbackForm`,
 * `SendFeedbackDialog` and `app.send-feedback.ts` so both apps say the same. Only the offline
 * lines are the phone's own, in the copy guide's connection wording (5.6).
 */
import type { FeedbackKind } from "@flump/api-contract";

export const FEEDBACK = {
  /** The page title, as web's dialog title and More's row. */
  title: "Send feedback",
  /** Web's dialog description. */
  intro: "Tell us about a bug, a problem or an idea.",
  kindLabel: "What is it about?",
  messageLabel: "Your message",
  /** The spec's note, word for word (web's `FEEDBACK_PRIVACY_HINT`). */
  privacyHint: "Please leave out account numbers and amounts unless they help explain it.",
  /** Web's small print, with "screen" for the phone's pages. */
  smallPrint: "We also send the name of the screen you are on and the app version.",
  kindRequired: "Choose what it is about",
  messageRequired: "Write your message",
  send: "Send feedback",
  sending: "Sending…",
  cancel: "Cancel",
  close: "Close",
  sent: "Feedback sent. Thank you for taking the time.",
  /** Web's `FALLBACK_ERROR`. */
  failed: "We could not send your feedback. Your message is still here. Try again.",
  /** Web's `SEND_FEEDBACK_INVALID`. */
  invalid: "Write a message of up to 4,000 characters and choose what it is about.",
  /** Web's rate-limited answer (`route-error.server.ts`). */
  rateLimited: "You have tried this a few times in a short while. Wait a little, then try again.",
  /** A 409: the first request with this key is still running after a lost answer. */
  inProgress: "Your note is still sending. Try again in a moment.",
  /** A send that could not reach Flump: nothing is kept for later, the words stay on screen. */
  offlineFailed:
    "You are offline, so your feedback was not sent. Your message is still here to send when you reconnect.",
  /** Opened, or left open, without a connection. */
  offlineNote: "You are offline. What you type stays here, so you can send it once you reconnect.",
} as const;

/** Web's options, in web's order. */
export const FEEDBACK_KIND_OPTIONS: ReadonlyArray<{ value: FeedbackKind; label: string }> = [
  { value: "bug", label: "Something is not working" },
  { value: "problem", label: "Something is hard to use" },
  { value: "idea", label: "An idea" },
];
