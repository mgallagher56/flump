import { describe, expect, it } from "vite-plus/test";
import { emailChangedEmail } from "./email-changed-email";

describe("emailChangedEmail", () => {
  it("says when it happened in UK time and how to get help, with no way to unsubscribe", () => {
    const { subject, text, html } = emailChangedEmail(new Date("2026-07-01T23:05:00.000Z"));
    expect(subject).toBe("Your Flump sign-in email was changed");
    expect(text).toContain("On 2 July 2026 at 00:05 (UK time)");
    expect(text).toContain("support@flump.io");
    expect(html).toContain("mailto:support@flump.io");
    expect(`${text}${html}`).not.toMatch(/unsubscribe/i);
  });
});
