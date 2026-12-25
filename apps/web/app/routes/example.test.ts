// @vitest-environment node
import { data, RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// The web server calls the backend over a private address, which nobody may be shown.
vi.mock("~/config.server", () => ({
  apiConfig: {
    apiBaseUrl: "http://backend.railway.internal:8080",
    publicApiBaseUrl: "https://api.example.test",
  },
}));
vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("~/features/example/exampleSession.server", () => ({
  offeredExamples: vi.fn(),
  exampleShown: vi.fn(),
}));

import { exampleShown, offeredExamples } from "~/features/example/exampleSession.server";
import { getAuthSession } from "~/utils/auth.server";
import { loader as connectAiLoader } from "./app.connect-ai";
import { action, loader } from "./example._index";
import { loader as notSavedLoader } from "./example.not-saved";

function args(path: string, form?: Record<string, string>): LoaderFunctionArgs {
  const url = new URL(path, "https://app.flump.test");
  const request = new Request(
    url,
    form ? { method: "POST", body: new URLSearchParams(form) } : undefined,
  );
  return { request, url, params: {}, pattern: "/", context: new RouterContextProvider() };
}
const session = (user: { id: string } | null) =>
  vi
    .mocked(getAuthSession)
    .mockResolvedValue({ user, accessToken: user && "token", headers: undefined });

interface Answer {
  status: number;
  to?: string | null;
  cookie?: string | null;
}

/** What a loader or action answered or threw, as a status, a place and a cookie. */
async function answer(run: () => Promise<object | null>): Promise<Answer> {
  const got: unknown = await run().catch((error: unknown) => error);
  if (got instanceof Response) {
    const { status, headers } = got;
    return { status, to: headers.get("Location"), cookie: headers.get("Set-Cookie") };
  }
  if (isRouteData(got)) {
    return { status: got.init?.status ?? 200 };
  }
  throw got;
}
const isRouteData = (value: unknown): value is ReturnType<typeof data> =>
  value instanceof data(null).constructor;

const switchBackTo = async (back: string) =>
  (await answer(async () => action(args("/example", { example: "mortgage", back })))).to;

beforeEach(() => {
  session(null);
  vi.mocked(offeredExamples).mockResolvedValue(["renting", "mortgage"]);
  vi.mocked(exampleShown).mockResolvedValue(null);
});

describe("Pick an example", () => {
  it("lists the examples on offer, and is never kept by a cache", async () => {
    const page = await loader(args("/example"));
    expect(page.data).toEqual({ offered: ["renting", "mortgage"] });
    expect(new Headers(page.init?.headers).get("Cache-Control")).toBe("no-store");
  });

  it("is a missing page while none is offered, for a visit and a choice", async () => {
    vi.mocked(offeredExamples).mockResolvedValue([]);
    expect((await answer(async () => loader(args("/example")))).status).toBe(404);
    const chosen = await answer(async () => action(args("/example", { example: "renting" })));
    expect(chosen.status).toBe(404);
  });

  it("sends somebody signed in to their own figures, and sets no cookie", async () => {
    session({ id: "real" });
    expect(await answer(async () => loader(args("/example")))).toMatchObject({ to: "/" });
    const chosen = await answer(async () => action(args("/example", { example: "renting" })));
    expect(chosen).toMatchObject({ to: "/", cookie: null });
  });

  it("keeps the choice in a cookie script cannot read, and opens Home", async () => {
    const chosen = await answer(async () => action(args("/example", { example: "renting" })));
    expect(chosen).toMatchObject({ status: 302, to: "/" });
    expect(chosen.cookie).toMatch(/flump_example=renting.*HttpOnly/);
  });

  it("switches on the page they were on, and nowhere else", async () => {
    expect(await switchBackTo("/app/budget?month=2026-12")).toBe("/app/budget?month=2026-12");
    expect(await switchBackTo("https://elsewhere.test/app/budget")).toBe("/");
  });

  it.each(["", "someone-else"])("refuses an example that is not on offer (%s)", async (example) => {
    const chosen = await answer(async () => action(args("/example", { example })));
    expect(chosen.status).toBe(400);
  });

  it("refuses one whose areas are closed", async () => {
    vi.mocked(offeredExamples).mockResolvedValue(["renting"]);
    const chosen = await answer(async () => action(args("/example", { example: "mortgage" })));
    expect(chosen.status).toBe(400);
  });

  it("leaves for the website, clearing the cookie", async () => {
    const left = await answer(async () => action(args("/example", { leave: "1" })));
    expect(left.status).toBe(302);
    expect(left.to).not.toMatch(/app\.flump\.test/);
    expect(left.cookie).toMatch(/flump_example=;.*Max-Age=0/);
  });
});

describe("the page in place of a form or a setting", () => {
  it("shows in an example only", async () => {
    vi.mocked(exampleShown).mockResolvedValue({ id: "renting", offered: ["renting"], details: [] });
    expect(await notSavedLoader(args("/example/not-saved"))).toBeNull();
    vi.mocked(exampleShown).mockResolvedValue(null);
    expect(await answer(async () => notSavedLoader(args("/example/not-saved")))).toMatchObject({
      to: "/example",
    });
    session({ id: "real" });
    expect(await answer(async () => notSavedLoader(args("/example/not-saved")))).toMatchObject({
      to: "/",
    });
  });
});

describe("Connect AI's own page", () => {
  it("opens in an example with two public addresses and nothing of the session's", async () => {
    session({ id: "example-renting" });
    vi.mocked(exampleShown).mockResolvedValue({ id: "renting", offered: ["renting"], details: [] });
    vi.stubEnv("VITE_MARKETING_URL", "https://site.example.test");
    expect(await connectAiLoader(args("/app/connect-ai"))).toEqual({
      guideUrl: "https://site.example.test/features/ai-connection#setup",
      serverUrl: "https://api.example.test/mcp",
    });
    vi.unstubAllEnvs();
  });

  it("gives somebody signed out nothing: Settings, which then asks them to sign in", async () => {
    session(null);
    vi.mocked(exampleShown).mockResolvedValue(null);
    expect(await answer(async () => connectAiLoader(args("/app/connect-ai")))).toEqual({
      status: 302,
      to: "/app/settings?tab=connect-ai",
      cookie: null,
    });
  });

  it("sends the signed-in app to the settings tab", async () => {
    session({ id: "real" });
    expect(await answer(async () => connectAiLoader(args("/app/connect-ai")))).toMatchObject({
      to: "/app/settings?tab=connect-ai",
    });
  });
});
