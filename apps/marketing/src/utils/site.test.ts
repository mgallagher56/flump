import { describe, expect, it } from "vite-plus/test";
import { mailto, signInHref, signUpHref } from "./site";

describe("site settings", () => {
  it("builds a mailto link with an encoded subject and none when omitted", () => {
    expect(mailto("a@example.invalid", "Flump privacy request")).toBe(
      "mailto:a@example.invalid?subject=Flump%20privacy%20request",
    );
    expect(mailto("a@example.invalid")).toBe("mailto:a@example.invalid");
  });

  it("signs in at the web app's login page", () => {
    expect(signInHref("https://app.example.test")).toBe("https://app.example.test/login");
  });

  it("signs up at the web app's sign-up page", () => {
    expect(signUpHref("https://app.example.test")).toBe("https://app.example.test/signup");
  });
});
