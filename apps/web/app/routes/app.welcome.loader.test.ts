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
  const request = new Request("http://localhost/app/welcome");
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};

import { isFocusedShell } from "~/features/onboarding/focusedShell";
import { forgetRootFeatures } from "~/services/root-features.server";
import { handle, loader } from "./app.welcome";

const answer = (profile: object, features: Array<string>) =>
  backendFetch.mockImplementation((endpoint) =>
    Promise.resolve(endpoint === "/user-profile" ? profile : { features }),
  );

const location = (result: unknown) =>
  result instanceof Response ? result.headers.get("Location") : null;

describe("app.welcome loader", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    forgetRootFeatures();
    getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: SESSION_TOKEN });
  });

  it("shows the tour to someone in set-up who has not seen it, and never sends the token", async () => {
    backendFetch.mockResolvedValue({ id: "p1", onboardingCompleted: false, introsSeen: ["tax"] });
    const result = await loader(routeArgs());
    expect(location(result)).toBeNull();
    expect(backendFetch).toHaveBeenCalledWith(
      "/user-profile",
      expect.objectContaining({ accessToken: SESSION_TOKEN }),
    );
    expect(JSON.stringify(result)).not.toContain(SESSION_TOKEN);
  });

  it("sends someone who has seen the tour on to set-up", async () => {
    answer({ id: "p1", onboardingCompleted: false, introsSeen: ["tour"] }, ["plus"]);
    expect(location(await loader(routeArgs()))).toBe("/app/onboarding");
  });

  it("sends them to the choice of ways while set-up with an AI app is open", async () => {
    answer({ id: "p1", onboardingCompleted: false, introsSeen: ["tour"] }, [
      "aiSetUp",
      "connectAi",
      "imports",
      "plus",
    ]);
    expect(location(await loader(routeArgs()))).toBe("/app/start");
  });

  it("sends someone who has finished set-up to the dashboard", async () => {
    backendFetch.mockResolvedValue({ id: "p1", onboardingCompleted: true, introsSeen: [] });
    expect(location(await loader(routeArgs()))).toBe("/");
  });

  it("is a focused page with no app navigation", () => {
    expect(isFocusedShell([{ handle }])).toBe(true);
  });
});
