// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@workos-inc/authkit-react-router", () => ({
  configure: vi.fn(),
  getSignUpUrl: vi.fn(async () => ({ url: "https://authkit.example/sign-up", headers: {} })),
}));

import { getSignUpUrl } from "@workos-inc/authkit-react-router";
import { loader } from "./signup._index";

const call = (path: string) => {
  const request = new Request(`https://app.example${path}`);
  return loader({ request, url: new URL(request.url), params: {}, context: {} } as never);
};

describe("signup route", () => {
  it("redirects the legacy /signUp casing to /signup with a 301", async () => {
    const response = await call("/signUp?ref=x");
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe("/signup?ref=x");
  });

  it.each([
    ["/signup/", "/signup"],
    ["/SIGNUP", "/signup"],
    ["/signUp?plan=pro&ref=x", "/signup?plan=pro&ref=x"],
  ])("redirects %s to %s with a 301", async (path, expected) => {
    const response = await call(path);
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(expected);
  });

  it("sends the canonical /signup to AuthKit", async () => {
    const response = await call("/signup");
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://authkit.example/sign-up");
  });

  const PERSON = "0b8f7c1e-2d34-4a56-8b90-1c2d3e4f5a6b";
  it.each([
    ["/split", "/split"],
    [`/split/join?me=${PERSON}`, `/split/join?me=${PERSON}`],
    ["/split/join", "/app"],
    [`/split/join?me=${PERSON}&next=//evil.example`, "/app"],
    [`/split/join?me=${PERSON}\n`, "/app"],
    ["//evil.example/split", "/app"],
    ["https://evil.example/split", "/app"],
    ["/split/../logout", "/app"],
  ])("asked to come back to %j, comes back to %s", async (returnTo, expected) => {
    await call(`/signup?returnTo=${encodeURIComponent(returnTo)}`);
    expect(vi.mocked(getSignUpUrl).mock.lastCall?.[0]).toBe(expected);
  });

  it.each([
    ["?plan=plus", "/app/plus?order=1"],
    ["?plan=pro", "/app"],
    ["?plan=PLUS", "/app"],
    ["?plan=//evil.example", "/app"],
    ["?plan=plus&returnTo=https://evil.example", "/app/plus?order=1"],
    ["?campaign=meta-budget-jan", "/app?campaign=meta-budget-jan"],
    ["?plan=plus&campaign=meta-budget-jan", "/app/plus?order=1&campaign=meta-budget-jan"],
    ["?returnTo=/split&campaign=meta-budget-jan", "/split"],
    ["?campaign=somebody@example.com", "/app"],
  ])("asked with %s, goes on to %s", async (search, expected) => {
    await call(`/signup${search}`);
    expect(vi.mocked(getSignUpUrl).mock.lastCall?.[0]).toBe(expected);
  });

  it("uses Flump's own page for both while it is on", async () => {
    vi.stubEnv("OWN_SIGN_IN", "true");
    const response = await call("/signup");
    expect(response.headers.get("Location")).toBe("/sign-in?returnTo=%2Fapp");
    const fromGroup = await call("/signup?returnTo=%2Fsplit");
    expect(fromGroup.headers.get("Location")).toBe("/sign-in?returnTo=%2Fsplit");
    const forPlus = await call("/signup?plan=plus");
    expect(forPlus.headers.get("Location")).toBe("/sign-in?returnTo=%2Fapp%2Fplus%3Forder%3D1");
    vi.unstubAllEnvs();
  });
});
