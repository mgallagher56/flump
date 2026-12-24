import { TOOL_SLUGS } from "@repo/ui/tools";
import { describe, expect, it } from "vite-plus/test";
import { mailto, signInHref, signUpHref, splitBillHref } from "./site";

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

  it("opens Split a bill at its address in the web app, a slug the app has", () => {
    const href = splitBillHref("https://app.example.test");
    expect(href).toBe("https://app.example.test/tools/split-a-bill-calculator");
    expect(TOOL_SLUGS).toContain(href.split("/").at(-1));
  });
});
