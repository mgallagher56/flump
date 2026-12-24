import { RouterContextProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { backendFetch } from "~/services/backend-client.server";
import { getAuthSession } from "~/utils/auth.server";
import { loader } from "./app._index";

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return { redirect: actual.redirect, RouterContextProvider: actual.RouterContextProvider };
});

vi.mock("~/utils/auth.server", () => ({
  getAuthSession: vi.fn().mockResolvedValue({ user: null, accessToken: null }),
}));

vi.mock("~/services/backend-client.server", () => ({ backendFetch: vi.fn() }));

describe("app._index route", () => {
  it("sends a signed-out visitor with ?demo=true to /login too (the sandbox is gone)", async () => {
    const request = new Request("http://localhost/app?demo=true");
    const result = await loader({ request, params: {}, context: {} } as any);
    expect(result.status).toBe(302);
    expect(result.headers.get("Location")).toBe("/login");
  });

  it("sends someone new to set-up, and someone who left it to Home", async () => {
    const request = new Request("http://localhost/app");
    const args = {
      request,
      pattern: "/app",
      url: new URL(request.url),
      params: {},
      context: new RouterContextProvider(),
    };
    const session = await getAuthSession(args);
    const goes = async (introsSeen: Array<string>) => {
      vi.mocked(getAuthSession).mockResolvedValueOnce(
        Object.assign({}, session, { user: { id: "u1" }, accessToken: "t" }),
      );
      vi.mocked(backendFetch).mockResolvedValueOnce({ onboardingCompleted: false, introsSeen });
      return (await loader(args)).headers.get("Location");
    };
    expect(await goes(["tour"])).toBe("/app/onboarding");
    expect(await goes(["tour", "setup"])).toBe("/");
  });

  it("sends a signed-out visitor without the parameter to /login", async () => {
    const request = new Request("http://localhost/app");
    const result = await loader({ request, params: {}, context: {} } as any);
    expect(result.status).toBe(302);
    expect(result.headers.get("Location")).toBe("/login");
  });
});
