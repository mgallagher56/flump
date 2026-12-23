import { describe, expect, it } from "vite-plus/test";
import { emailChangeError, emailChangeProblem, looksLikeEmail } from "./emailChange.js";

describe("emailChangeProblem", () => {
  it.each([
    ["email_unchanged", "unchanged"],
    ["email_change_code_refused", "codeRefused"],
    ["email_change_needs_support", "needsSupport"],
    ["recent_login_required", "recentLogin"],
    ["validation_failed", "refused"],
    ["service_unavailable", "failed"],
    [undefined, "failed"],
  ])("reads %s as %s", (code, problem) => {
    expect(emailChangeProblem(code)).toBe(problem);
  });
});

describe("emailChangeError", () => {
  it("says nothing changed only while asking for the code", () => {
    expect(emailChangeError("start", "failed")).toContain("Your email has not changed");
    expect(emailChangeError("confirm", "failed")).toContain(
      "could not tell whether your email changed",
    );
  });

  it("says how to reach us where only we can make the change", () => {
    expect(emailChangeError("start", "needsSupport")).toContain("Send feedback");
  });
});

describe("looksLikeEmail", () => {
  it.each(["a@example.com", " a.b+c@mail.example.co.uk "])("takes %s", (typed) => {
    expect(looksLikeEmail(typed)).toBe(true);
  });
  it.each(["", "a", "a@b", "a b@example.com", "a@@example.com"])("refuses %j", (typed) => {
    expect(looksLikeEmail(typed)).toBe(false);
  });
});
