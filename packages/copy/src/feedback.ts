/**
 * "Send feedback" words (spec 11 Dec 2026), shown by web and the phone. Words only one app shows
 * say "Web." or "Phone." on their line. The offline lines are the phone's, in the copy guide's
 * connection wording (5.6).
 */
import type { FeedbackKind } from "@flump/api-contract";

export const FEEDBACK = {
  /** Web's dialog title, and the phone's page title and More row. */
  title: "Send feedback",
  intro: "Tell us about a bug, a problem or an idea.",
  kindLabel: "What is it about?",
  messageLabel: "Your message",
  /** The spec's note, word for word. */
  privacyHint: "Please leave out account numbers and amounts unless they help explain it.",
  /** Phone. */
  smallPrint: "We also send the name of the screen you are on and the app version.",
  /** Web. */
  smallPrintWeb: "We also send the name of the page you are on and the app version.",
  kindRequired: "Choose what it is about",
  messageRequired: "Write your message",
  send: "Send feedback",
  sending: "Sending…",
  cancel: "Cancel",
  close: "Close",
  /** The title once a note is sent. */
  sentTitle: "Feedback sent",
  sent: "Thank you for taking the time. We read every note. We may email you if we need to know more, but we cannot reply to them all.",
  failed: "We could not send your feedback. Your message is still here. Try again.",
  /** What was sent does not fit the contract. */
  invalid: "Write a message of up to 4,000 characters and choose what it is about.",
  /** Phone. Web's own comes with the server's answer. */
  rateLimited: "You have tried this a few times in a short while. Wait a little, then try again.",
  /** Phone. A 409: the first request with this key is still running after a lost answer. */
  inProgress: "Your note is still sending. Try again in a moment.",
  /** Phone. A send that could not reach Flump: nothing is kept for later, the words stay on screen. */
  offlineFailed:
    "You are offline, so your feedback was not sent. Your message is still here to send when you reconnect.",
  /** Phone. Opened, or left open, without a connection. */
  offlineNote: "You are offline. What you type stays here, so you can send it once you reconnect.",
} as const;

/** The kind by its key, in the sender's own words: the owner's inbox. */
export const FEEDBACK_KIND_NAME: Readonly<Record<FeedbackKind, string>> = {
  bug: "Something is not working",
  problem: "Something is hard to use",
  idea: "An idea",
};

/** What a note can be about, in order. */
export const FEEDBACK_KIND_OPTIONS: ReadonlyArray<{ value: FeedbackKind; label: string }> = [
  { value: "bug", label: FEEDBACK_KIND_NAME.bug },
  { value: "problem", label: FEEDBACK_KIND_NAME.problem },
  { value: "idea", label: FEEDBACK_KIND_NAME.idea },
];

/** Phone. Under an AI answer: opens Send feedback. Both stores want AI answers to be reportable in the app. */
export const REPORT_AI_ANSWER = "Report this answer";
