import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The global test setup stubs parts of react-router; the loader needs the real `data`.
vi.mock("react-router", async () => await vi.importActual("react-router"));

// Built at runtime so no secret-looking literal sits in the source.
const SESSION_TOKEN = ["sentinel", "session", "token", String(Date.now())].join("-");

const getAuthSession =
  vi.fn<(args: LoaderFunctionArgs) => Promise<{ user: { id: string }; accessToken: string }>>();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Parameters<typeof getAuthSession>) => getAuthSession(...a),
  requireAccessToken: ({ accessToken }: { accessToken?: string | null }) => accessToken,
}));

const backendFetch =
  vi.fn<(endpoint: string, opts?: { accessToken?: string | null }) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

const routeArgs = (): LoaderFunctionArgs => {
  const request = new Request("http://localhost/app/onboarding");
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};

import { loader } from "./app.onboarding";

describe("app.onboarding loader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: SESSION_TOKEN });
    backendFetch.mockResolvedValue({ id: "p1", enabledPages: ["accounts"], introsSeen: ["tour"] });
  });

  it("returns the profile and user without any access token", async () => {
    const result = await loader(routeArgs());
    if (result instanceof Response) {
      throw new Error("expected the profile, got a redirect");
    }

    // Positive control: the server really used the token to load the profile.
    expect(backendFetch).toHaveBeenCalledWith(
      "/user-profile",
      expect.objectContaining({ accessToken: SESSION_TOKEN }),
    );
    expect(Object.keys(result.data).sort()).toEqual(["user", "userProfile"]);
    expect(result.data).not.toHaveProperty("accessToken");
    expect(JSON.stringify(result.data)).not.toContain(SESSION_TOKEN);
  });

  it("sends someone who has not seen the tour to the welcome tour first", async () => {
    backendFetch.mockResolvedValue({ id: "p1", enabledPages: ["accounts"], introsSeen: [] });
    const result = await loader(routeArgs());
    expect(result instanceof Response ? result.headers.get("Location") : null).toBe("/app/welcome");
  });

  it("sends someone who has finished setup to the dashboard", async () => {
    backendFetch.mockResolvedValueOnce({ id: "p1", onboardingCompleted: true });
    const result = await loader(routeArgs());
    expect(result).toBeInstanceOf(Response);
    if (!(result instanceof Response)) {
      throw new Error("expected a redirect");
    }
    expect(result.status).toBe(302);
    expect(result.headers.get("Location")).toBe("/");
  });
});
