// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { linkTokenCookie } from "./linkTokenCookie.server";

const cookie = linkTokenCookie({
  name: "flump_test",
  path: "/join",
  token: { safeParse: (value) => ({ success: value === "good" }) },
});
const request = (url: string, headers: Record<string, string> = {}) =>
  new Request(url, { headers });

describe("linkTokenCookie", () => {
  it("is HttpOnly, for its own path, for an hour, and Secure over https", () => {
    const flags = "Path=/join; HttpOnly; SameSite=Lax";
    expect(cookie.set("good", request("https://a.example/"))).toBe(
      `flump_test=good; ${flags}; Max-Age=3600; Secure`,
    );
    expect(cookie.set("good", request("http://localhost/"))).toBe(
      `flump_test=good; ${flags}; Max-Age=3600`,
    );
    expect(cookie.clear(request("http://localhost/", { "x-forwarded-proto": "https, http" }))).toBe(
      `flump_test=; ${flags}; Max-Age=0; Secure`,
    );
  });

  it.each([
    ["flump_test=good", "good"],
    ["other=1; flump_test=good", "good"],
    ["flump_test=bad", null],
    ["xflump_test=good", null],
    ["", null],
  ])("reads %j as %j", (header, token) => {
    expect(cookie.read(request("http://localhost/", { Cookie: header }))).toBe(token);
  });
});
