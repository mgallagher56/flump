import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const SESSION_TOKEN = ["sentinel", "session", "token", String(Date.now())].join("-");

const getAuthSession =
  vi.fn<(args: LoaderFunctionArgs) => Promise<{ user: { id: string }; accessToken: string }>>();
vi.mock("~/utils/auth.server", () => ({
  getAuthSession: (...a: Parameters<typeof getAuthSession>) => getAuthSession(...a),
  requireAccessToken: ({ accessToken }: { accessToken?: string | null }) => accessToken,
}));

const backendFetch = vi.fn<(endpoint: string) => Promise<object>>();
vi.mock("~/services/backend-client.server", () => ({
  backendFetch: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
  backendFetchAll: (...a: Parameters<typeof backendFetch>) => backendFetch(...a),
}));

import { ARRIVING, CLAUDE, OPEN_IMPORT, SAVED_IMPORT } from "~/features/ai-set-up/testing";
import { isFocusedShell } from "~/features/onboarding/focusedShell";
import { BackendError } from "~/services/backend-error";
import { forgetRootFeatures } from "~/services/root-features.server";
import { handle, loader as startLoader } from "./app.start._index";
import { handle as aiHandle, loader as aiLoader } from "./app.start.ai";

const args = (path: string): LoaderFunctionArgs => {
  const request = new Request(`http://localhost${path}`);
  return {
    request,
    url: new URL(request.url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
};

const OPEN = ["aiSetUp", "connectAi", "imports", "plus"];
const DUE = { id: "p1", onboardingCompleted: false, introsSeen: ["tour"], country: "GB" };
const DONE = { ...DUE, onboardingCompleted: true };

const answers = new Map<string, object>();
const location = (result: unknown) =>
  result instanceof Response ? result.headers.get("Location") : null;
const openAi = async () => {
  const result = await aiLoader(args("/app/start/ai"));
  if (result instanceof Response) {
    throw new Error("expected the page, got a redirect");
  }
  return result.data;
};

describe("the loaders of set-up with an AI app", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    forgetRootFeatures();
    getAuthSession.mockResolvedValue({ user: { id: "u1" }, accessToken: SESSION_TOKEN });
    answers.set("/user-profile", DUE);
    answers.set("/features", { features: OPEN });
    answers.set("/me/entitlements", { plus: true, until: null, source: null, shared: false });
    answers.set("/ai-data-access", { dataSets: ["accounts"], showPersonalDetails: true });
    answers.set("/mcp-connections", [CLAUDE]);
    answers.set("/imports", []);
    backendFetch.mockImplementation(async (endpoint) => {
      const answer = answers.get(endpoint) ?? new Error(`no answer for ${endpoint}`);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    });
  });

  it("opens both pages while set-up is due and every part is open", async () => {
    expect(await startLoader(args("/app/start"))).toBeNull();
    const page = await openAi();
    expect(page.facts).toEqual({ setUpDone: false, leftOut: ["salary", "region", "age"] });
    expect(page.address).toMatch(/\/mcp$/);
    expect(page.progress).toMatchObject({
      plus: true,
      dataSets: ["accounts"],
      sharesDetails: true,
      apps: [CLAUDE],
      review: null,
    });
    expect(JSON.stringify(page)).not.toContain(SESSION_TOKEN);
  });

  it("sends people to the questions when a part is closed, or unknown", async () => {
    for (const features of [{ features: ["aiSetUp"] }, new Error("offline")]) {
      forgetRootFeatures();
      answers.set("/features", features);
      expect(location(await startLoader(args("/app/start")))).toBe("/app/onboarding");
      expect(location(await aiLoader(args("/app/start/ai")))).toBe("/app/onboarding");
    }
  });

  it("shows the tour first", async () => {
    answers.set("/user-profile", { ...DUE, introsSeen: [] });
    expect(location(await startLoader(args("/app/start")))).toBe("/app/welcome");
    expect(location(await aiLoader(args("/app/start/ai")))).toBe("/app/welcome");
  });

  it("after set-up has only the AI app's page, and Home when that is closed", async () => {
    answers.set("/user-profile", DONE);
    expect(location(await startLoader(args("/app/start")))).toBe("/");
    expect((await openAi()).facts.setUpDone).toBe(true);
    forgetRootFeatures();
    answers.set("/features", { features: [] });
    expect(location(await aiLoader(args("/app/start/ai")))).toBe("/");
  });

  it("gives the open import and the newest saved one", async () => {
    answers.set("/imports", [...ARRIVING.imports, SAVED_IMPORT, { ...SAVED_IMPORT, rows: 1 }]);
    const { progress } = await openAi();
    expect(progress?.imports.map(({ status, rows }) => [status, rows])).toEqual([
      ["staged", OPEN_IMPORT.rows],
      ["committed", SAVED_IMPORT.rows],
    ]);
  });

  it("opens the page without progress when it cannot be read, but not without a sign-in", async () => {
    answers.set("/imports", new BackendError("server", "/imports", 503));
    expect((await openAi()).progress).toBeNull();
    answers.set("/imports", new BackendError("unauthorised", "/imports", 401));
    await expect(aiLoader(args("/app/start/ai"))).rejects.toMatchObject({
      init: { status: 401 },
    });
  });

  it("is a focused page with no app navigation", () => {
    expect(isFocusedShell([{ handle }])).toBe(true);
    expect(isFocusedShell([{ handle: aiHandle }])).toBe(true);
  });
});
