// @vitest-environment node
import { AccountListResponse, UserProfileResponse } from "@flump/api-contract";
import { EXAMPLE_IDS } from "@flump/copy/example";
import { RouterContextProvider } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { writeWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { applyRefreshedCookies } from "~/security/session-cookies.server";
import { handleApiProxy } from "~/services/api-proxy.server";
import { backendFetch, backendFetchBytes } from "~/services/backend-client.server";
import { getAuthSession } from "~/utils/auth.server";
import {
  exampleShown,
  forgetOpenAreas,
  hasExamplesNow,
  offeredExamples,
} from "./exampleSession.server";

const authkit = vi.hoisted(() => ({ loader: vi.fn() }));
vi.mock("@workos-inc/authkit-react-router", () => ({ authkitLoader: authkit.loader }));

const SIGNED_OUT = { data: { user: null, accessToken: null } };
const SIGNED_IN = { data: { user: { id: "user_1" }, accessToken: "real-token", sessionId: "s1" } };

/** Every address asked over the network, with the credential sent. */
let network: Array<{ url: string; authorization: string | null }>;
let areas: Array<string>;

beforeEach(() => {
  network = [];
  areas = ["exampleView", "accountsList", "budget", "savings", "mortgage", "debt"];
  forgetOpenAreas();
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    network.push({
      url: new URL(String(input)).pathname,
      authorization: new Headers(init?.headers).get("authorization"),
    });
    return Response.json({ features: areas });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  authkit.loader.mockReset();
});

function visit(
  cookie: string,
  init: Omit<RequestInit, "headers"> & { path?: string; headers?: Record<string, string> } = {},
): LoaderFunctionArgs {
  const { path = "/app/accounts", headers, ...rest } = init;
  const url = `https://app.example.test${path}`;
  return {
    request: new Request(url, { ...rest, headers: { cookie, ...headers } }),
    url: new URL(url),
    pattern: "/",
    params: {},
    context: new RouterContextProvider(),
  };
}

/** What Renting needs open. */
const NEEDED = ["accountsList", "budget", "savings"];

const PUBLIC_LIST = { url: "/v1/features/public", authorization: null };

describe("a session made of example figures", () => {
  it.each(EXAMPLE_IDS)("reads %s's figures and asks the backend for nothing else", async (id) => {
    authkit.loader.mockResolvedValue(SIGNED_OUT);
    const session = await getAuthSession(visit(`flump_example=${id}`));
    const accessToken = session.accessToken ?? "";
    const accounts = await backendFetch("/accounts", { accessToken, schema: AccountListResponse });
    expect(accounts.length).toBeGreaterThan(0);
    const profile = await backendFetch("/user-profile", {
      accessToken,
      schema: UserProfileResponse,
    });
    expect(profile.userId).toBe(session.user.id);
    expect(network).toEqual([PUBLIC_LIST]);
  });

  it("gives the switch the chosen example's own figures, and a real session none", async () => {
    authkit.loader.mockResolvedValue(SIGNED_OUT);
    const { accessToken } = await getAuthSession(visit("flump_example=mortgage"));
    const shown = await exampleShown(accessToken);
    expect(shown?.id).toBe("mortgage");
    expect(shown?.details).toContainEqual({ label: "Salary", value: "£35,000 a year" });
    expect(await exampleShown("real-token")).toBeNull();
    expect(await exampleShown(null)).toBeNull();
  });

  it("refuses every way of saving or downloading, without the network", async () => {
    authkit.loader.mockResolvedValue(SIGNED_OUT);
    const cookie = "flump_example=renting";
    const { accessToken } = await getAuthSession(visit(cookie));
    const token = accessToken ?? "";
    await expect(
      backendFetch("/accounts", {
        accessToken: token,
        method: "POST",
        body: {},
        schema: null,
        allowEmpty: true,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      backendFetchBytes("/tax-records/1/receipt", { accessToken: token }),
    ).rejects.toMatchObject({ status: 404 });
    const proxied = await handleApiProxy(
      visit(cookie, {
        path: "/api/user-profile",
        method: "PATCH",
        body: JSON.stringify({ firstName: "A" }),
        headers: {
          "content-type": "application/json",
          "x-flump-request": "1",
          origin: "https://app.example.test",
        },
      }),
    );
    expect(proxied.status).toBe(403);
    expect(network).toEqual([PUBLIC_LIST]);
  });

  it("never stands in front of a real account, and is forgotten once there is one", async () => {
    authkit.loader.mockResolvedValue(SIGNED_IN);
    vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(32));
    const now = Date.now();
    const who = { userId: "user_1", sessionId: "s1" };
    const record = await writeWebSignIn(new Request("https://app.example.test"), {
      ...who,
      startedAt: now,
      usedAt: now,
      isKept: false,
    });
    const args = visit(`flump_example=renting; ${record.split(";")[0]}; flump_open=1`);
    const session = await getAuthSession(args);
    expect(session.accessToken).toBe("real-token");
    expect(network).toEqual([]);
    const response = applyRefreshedCookies(args.context, new Response());
    expect(response.headers.getSetCookie()).toEqual([
      "flump_example=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
  });

  it.each([
    ["the area is closed", "flump_example=renting", NEEDED],
    ["an area it needs is closed", "flump_example=mortgage", ["exampleView", ...NEEDED]],
    ["the cookie names no example", "flump_example=someone-else", ["exampleView", ...NEEDED]],
    [
      "the cookie holds a token of its own",
      "flump_example=example-figures:renting",
      ["exampleView", ...NEEDED],
    ],
  ])("is no session when %s", async (_why, cookie, open) => {
    areas = open;
    authkit.loader.mockResolvedValue(SIGNED_OUT);
    const session = await getAuthSession(visit(cookie), { ensureSignedIn: false });
    expect(session).toMatchObject({ user: null, accessToken: null });
  });

  it.each(["/login", "/signup", "/household/join", "/app/settings", "/account/export"])(
    "leaves somebody at %s as signed out",
    async (path) => {
      authkit.loader.mockResolvedValue(SIGNED_OUT);
      const session = await getAuthSession(visit("flump_example=renting", { path }), {
        ensureSignedIn: false,
      });
      expect(session).toMatchObject({ user: null, accessToken: null });
      expect(network).toEqual([]);
    },
  );
});

describe("asking which areas are open", () => {
  it("shares one read between everybody asking at once, and keeps the answer", async () => {
    areas = [];
    expect(await Promise.all([offeredExamples(), offeredExamples()])).toEqual([[], []]);
    expect(await offeredExamples()).toEqual([]);
    expect(network).toEqual([PUBLIC_LIST]);
  });

  it("carries on with the last list when a read fails, and asks again five seconds later", async () => {
    vi.useFakeTimers();
    areas = ["exampleView", ...NEEDED];
    expect(await offeredExamples()).toEqual(["renting"]);
    vi.advanceTimersByTime(30_000);
    const failing = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", failing);
    expect(await offeredExamples()).toEqual(["renting"]);
    const asked = failing.mock.calls.length;
    vi.advanceTimersByTime(4999);
    await offeredExamples();
    expect(failing).toHaveBeenCalledTimes(asked);
    vi.advanceTimersByTime(1);
    vi.stubGlobal("fetch", async () => Response.json({ features: [] }));
    expect(await offeredExamples()).toEqual([]);
    vi.useRealTimers();
  });

  it("never holds up the sign-in page for a list that does not come", async () => {
    expect(await hasExamplesNow()).toBe(true);
    forgetOpenAreas();
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => Promise.withResolvers<Response>().promise);
    const mention = hasExamplesNow();
    await vi.advanceTimersByTimeAsync(300);
    expect(await mention).toBe(false);
    vi.useRealTimers();
  });
});
