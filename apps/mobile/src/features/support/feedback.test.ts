import { CreateFeedbackRequest } from "@flump/api-contract";
import { FALLBACK_FEEDBACK_SOURCE, feedbackPlatform, feedbackSource } from "./feedback";

describe("feedbackSource", () => {
  it("names the screen under mobile.", () => {
    expect(feedbackSource("more")).toBe("mobile.more");
  });

  it("drops characters the contract refuses, and trailing dots", () => {
    expect(feedbackSource("acc/ounts?id=1 2.")).toBe("mobile.accountsid12");
  });

  it("with no screen name, sends plain mobile", () => {
    expect(feedbackSource(undefined)).toBe(FALLBACK_FEEDBACK_SOURCE);
    expect(feedbackSource("")).toBe("mobile");
  });

  it("keeps the key within 64 characters, so the contract takes it", () => {
    const key = feedbackSource("x".repeat(100));
    // "mobile." is 7 characters, then 57 x's: 64 in all.
    expect(key).toBe(`mobile.${"x".repeat(57)}`);
    const parsed = CreateFeedbackRequest.safeParse({
      kind: "idea",
      message: "Hello",
      source: key,
      appVersion: "1.0.0",
      platform: "ios",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("feedbackPlatform", () => {
  it("is ios on iOS and android on Android", () => {
    expect(feedbackPlatform("ios")).toBe("ios");
    expect(feedbackPlatform("android")).toBe("android");
  });
});
