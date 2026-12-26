// @vitest-environment node
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { writeWebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import type { WebSignIn } from "~/features/auto-sign-out/webSignIn.server";
import { applyRefreshedCookies } from "~/security/session-cookies.server";
import { getAuthSession } from "./auth.server";

vi.mock("react-router", async () => await vi.importActual("react-router"));

interface AuthkitAnswer {
  data: { user: { id: string } | null; accessToken: string | null; sessionId?: string };
  init?: { headers: Headers };
}
const authkitLoader =
  vi.fn<
    (
      args: LoaderFunctionArgs,
      callback: unknown,
      options: { ensureSignedIn: boolean },
    ) => Promise<AuthkitAnswer>
  >();
vi.mock("@workos-inc/authkit-react-router", () => ({
  authkitLoader: (...args: Parameters<typeof authkitLoader>) => authkitLoader(...args),
}));
const endWorkOsSession = vi.hoisted(() => vi.fn<(accessToken: string) => Promise<void>>());
vi.mock("~/features/auto-sign-out/endWorkOsSession.server", () => ({ endWorkOsSession }));

const { RouterContextProvider } = await import("react-router");

const PAGE = "http://localhost:3000/app/budget?month=2026-12";
const REFRESHED = "wos-session=new; Path=/; HttpOnly";

async function argsWith(signIn: Partial<WebSignIn> | null, tab = "flump_open=1") {
  const record =
    signIn &&
    (await writeWebSignIn(new Request(PAGE), {
      userId: "u1",
      sessionId: "s1",
      startedAt: Date.now(),
      usedAt: Date.now(),
      isKept: false,
      ...signIn,
    }));
  const cookie = ["wos-session=sealed", record?.split(";")[0], tab].filter(Boolean).join("; ");
  const args: LoaderFunctionArgs = {
    request: new Request(PAGE, { headers: { Cookie: cookie } }),
    url: new URL(PAGE),
    pattern: "/app/budget",
    params: {},
    context: new RouterContextProvider(),
  };
  return args;
}

const cookiesSet = (args: LoaderFunctionArgs) =>
  applyRefreshedCookies(args.context, new Response("ok")).headers.getSetCookie();

const HOUR = 60 * 60_000;

beforeEach(() => {
  vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(32));
  endWorkOsSession.mockReset();
  authkitLoader.mockReset();
  authkitLoader.mockResolvedValue({
    data: { user: { id: "u1" }, accessToken: "tok", sessionId: "s1" },
    init: { headers: new Headers({ "Set-Cookie": REFRESHED }) },
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("getAuthSession and the website's own limits", () => {
  it("gives a sign-in within them, and says what is left", async () => {
    const args = await argsWith({});
    const session = await getAuthSession(args);
    expect(session.user).toEqual({ id: "u1" });
    expect(session.webSignIn?.isKept).toBe(false);
    expect(session.webSignIn?.endsInMs).toBeGreaterThan(11 * HOUR);
    expect(cookiesSet(args)).toEqual([REFRESHED]);
    expect(endWorkOsSession).not.toHaveBeenCalled();
  });

  it.each([
    ["unused", { usedAt: Date.now() - HOUR }, undefined],
    ["closed", {}, ""],
    ["longest", { startedAt: Date.now() - 13 * HOUR }, undefined],
  ])("ends one that is past them (%s), here and at WorkOS", async (why, signIn, tab) => {
    const args = await argsWith(signIn, tab);
    const session = await getAuthSession(args, { ensureSignedIn: false });
    expect(session).toMatchObject({ user: null, accessToken: null, ended: { why } });
    expect(endWorkOsSession).toHaveBeenCalledExactlyOnceWith("tok");
    const cleared = cookiesSet(args);
    expect(cleared).not.toContain(REFRESHED);
    expect(cleared.every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
    expect(cleared.map((cookie) => cookie.split("=")[0])).toEqual(
      expect.arrayContaining(["wos-session", "flump_web_sign_in", "flump_open"]),
    );
  });

  it("ends one with no record, so deleting the record gains nothing", async () => {
    const session = await getAuthSession(await argsWith(null), { ensureSignedIn: false });
    expect(session).toMatchObject({ user: null, accessToken: null });
    expect(endWorkOsSession).toHaveBeenCalledTimes(1);
  });

  it("sends the person to Flump's sign-in page, back to where they were, with the reason", async () => {
    vi.stubEnv("OWN_SIGN_IN", "true");
    const refused: unknown = await getAuthSession(await argsWith({}, "")).catch(
      (error: unknown) => error,
    );
    if (!(refused instanceof Response)) {
      throw new Error("expected a redirect");
    }
    expect(refused.headers.get("Location")).toBe(
      "/sign-in?returnTo=%2Fapp%2Fbudget%3Fmonth%3D2026-12&ended=closed",
    );
  });

  it("asks WorkOS's page for a new sign-in without the cookie of the ended one", async () => {
    vi.stubEnv("OWN_SIGN_IN", "");
    const toWorkOs = new Response(null, { status: 302 });
    const args = await argsWith({}, "");
    authkitLoader.mockImplementation(async ({ request }, _callback, { ensureSignedIn }) => {
      if (ensureSignedIn && !request.headers.has("Cookie")) {
        throw toWorkOs;
      }
      return { data: { user: { id: "u1" }, accessToken: "tok", sessionId: "s1" } };
    });
    await expect(getAuthSession(args)).rejects.toBe(toWorkOs);
  });
});
