import { describe, expect, it } from "vite-plus/test";
import { FEEDBACK, FEEDBACK_KIND_OPTIONS } from "./feedback.js";

describe("feedback words", () => {
  it("offers the three kinds in order", () => {
    expect(FEEDBACK_KIND_OPTIONS).toEqual([
      { value: "bug", label: "Something is not working" },
      { value: "problem", label: "Something is hard to use" },
      { value: "idea", label: "An idea" },
    ]);
  });

  it("pins the words both apps show", () => {
    expect([
      FEEDBACK.title,
      FEEDBACK.intro,
      FEEDBACK.kindLabel,
      FEEDBACK.messageLabel,
      FEEDBACK.privacyHint,
      FEEDBACK.kindRequired,
      FEEDBACK.messageRequired,
      FEEDBACK.send,
      FEEDBACK.sending,
      FEEDBACK.cancel,
      FEEDBACK.close,
      FEEDBACK.sentTitle,
      FEEDBACK.sent,
      FEEDBACK.failed,
      FEEDBACK.invalid,
    ]).toEqual([
      "Send feedback",
      "Tell us about a bug, a problem or an idea.",
      "What is it about?",
      "Your message",
      "Please leave out account numbers and amounts unless they help explain it.",
      "Choose what it is about",
      "Write your message",
      "Send feedback",
      "Sending…",
      "Cancel",
      "Close",
      "Feedback sent",
      "Thank you for taking the time. We read every note. We may email you if we need to know more, but we cannot reply to them all.",
      "We could not send your feedback. Your message is still here. Try again.",
      "Write a message of up to 4,000 characters and choose what it is about.",
    ]);
  });

  it("names the page on web and the screen on the phone", () => {
    expect(FEEDBACK.smallPrintWeb).toBe(
      "We also send the name of the page you are on and the app version.",
    );
    expect(FEEDBACK.smallPrint).toBe(
      "We also send the name of the screen you are on and the app version.",
    );
  });
});
