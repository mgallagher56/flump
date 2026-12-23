// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@workos-inc/authkit-react-router", () => ({
  configure: vi.fn(),
  getSignInUrl: vi.fn(async () => ({ url: "https://authkit.example/sign-in", headers: {} })),
}));

import { RouterContextProvider } from "react-router";
import { loader } from "./login._index";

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
});
