// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@workos-inc/authkit-react-router", () => ({
  configure: vi.fn(),
  getSignInUrl: vi.fn(async () => ({ url: "https://authkit.example/sign-in", headers: {} })),
}));

import { getSignInUrl } from "@workos-inc/authkit-react-router";
import { RouterContextProvider } from "react-router";
import { loader } from "./login._index";

const PERSON = "0b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b";

const goesTo = async (path: string) => {
  const request = new Request(`https://app.example${path}`);
  const response = await loader({
    request,
    url: new URL(request.url),
    params: {},
    pattern: "/login",
    context: new RouterContextProvider(),
  });
  return response.headers.get("Location");
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("login route", () => {
  it("sends people to WorkOS's page while Flump's own is off", async () => {
    expect(await goesTo("/login")).toBe("https://authkit.example/sign-in");
  });

  it("sends people to Flump's own page while it is on, and to WorkOS's when asked", async () => {
    vi.stubEnv("OWN_SIGN_IN", "true");
    expect(await goesTo("/login")).toBe("/sign-in?returnTo=%2Fapp");
    expect(await goesTo("/login?with=workos")).toBe("https://authkit.example/sign-in");
  });

  it("never carries another site's address to the page", async () => {
    vi.stubEnv("OWN_SIGN_IN", "true");
    expect(await goesTo("/login?returnTo=https://evil.test/")).toBe("/sign-in?returnTo=%2Fapp");
  });

  it.each([
    ["/split", "/split"],
    [`/split/join?me=${PERSON}`, `/split/join?me=${PERSON}`],
    ["/split/join", "/app"],
    [`/split/join?me=${PERSON}&next=//evil.example`, "/app"],
    ["//evil.example/split", "/app"],
    ["https://evil.example/split", "/app"],
    ["/split/../logout", "/app"],
  ])("asked for %j, comes back to %s from either page", async (returnTo, expected) => {
    const path = `/login?returnTo=${encodeURIComponent(returnTo)}`;
    await goesTo(path);
    expect(vi.mocked(getSignInUrl).mock.lastCall?.[0]).toBe(expected);
    vi.stubEnv("OWN_SIGN_IN", "true");
    expect(await goesTo(path)).toBe(`/sign-in?returnTo=${encodeURIComponent(expected)}`);
  });
});
