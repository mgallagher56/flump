// @vitest-environment node
import { FeedbackSource } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { FALLBACK_FEEDBACK_SOURCE, feedbackSource } from "./feedbackSource";

describe("feedbackSource", () => {
  it("turns a page path into a dotted key", () => {
    expect(feedbackSource("/app/budget")).toBe("app.budget");
    expect(feedbackSource("/app/take-home")).toBe("app.take-home");
  });

  it("never sends a record id: the id segment becomes `id`", () => {
    expect(feedbackSource("/app/accounts/00000000-0000-4000-8000-000000000001")).toBe(
      "app.accounts.id",
    );
    expect(feedbackSource("/app/imports/12345")).toBe("app.imports.id");
  });

  it("falls back to `app` for the home page or a path with nothing usable", () => {
    expect(feedbackSource("/")).toBe(FALLBACK_FEEDBACK_SOURCE);
    expect(feedbackSource("/%%%/***")).toBe(FALLBACK_FEEDBACK_SOURCE);
  });

  it("starts with a letter and drops characters the API refuses", () => {
    expect(feedbackSource("/_x/app/budget")).toBe("x.app.budget");
    // A number is an id, so it is named, not sent.
    expect(feedbackSource("/2026/app")).toBe("id.app");
    expect(feedbackSource("/app/bü dget")).toBe("app.bdget");
  });

  it("is at most 64 characters and always a key the API accepts", () => {
    const long = `/app/${"section-".repeat(20)}`;
    const key = feedbackSource(long);
    expect(key.length).toBeLessThanOrEqual(64);
    expect(FeedbackSource.safeParse(key).success).toBe(true);
    expect(key.endsWith("-")).toBe(false);
  });
});
