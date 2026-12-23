// @vitest-environment node
import { SPLIT_JOIN } from "@flump/copy/splitCosts";
import type { LoaderFunctionArgs } from "react-router";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-router", async () => await vi.importActual("react-router"));
vi.mock("~/utils/auth.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/utils/auth.server")>()),
  getAuthSession: vi.fn(),
}));

import { forgetRootFeatures } from "~/services/root-features.server";
import { getAuthSession } from "~/utils/auth.server";
import {
  joinGroupAction,
  loadJoinGroup,
  loadSharedGroup,
  openSplitLink,
} from "./split-link.server";
import { LINK_TOKEN, LISBON, PRIYA, SHARED_LISBON } from "./splitCosts.fixtures";

const COOKIE = `flump_split_link=${LINK_TOKEN}`;
const SIGN_IN = "https://auth.example.test/sign-in";
const realFetch = globalThis.fetch;

type Reply = { status?: number; body?: object };
/** Answers each backend path (after /v1); one with no answer of its own is a fault. */
const backend = (replies: Record<string, Reply>) => {
  const calls = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const reply = replies[String(input).replace(/^.*\/v1/, "")];
    return reply
      ? new Response(JSON.stringify(reply.body ?? {}), {
          status: reply.status ?? 200,
          headers: { "Content-Type": "application/json" },
        })
      : new Response("{}", { status: 500 });
  });
  globalThis.fetch = calls;
  return calls;
};
const OPENS: Record<string, Reply> = { "/split-links/open": { body: SHARED_LISBON } };
const AREA_OPEN: Record<string, Reply> = {
  "/features/public": { body: { features: ["splitCosts"] } },
};

const args = (
  path: string,
  {
    cookie = COOKIE,
    method = "GET",
    token,
  }: { cookie?: string; method?: string; token?: string } = {},
): LoaderFunctionArgs => {
  const request = new Request(`https://app.example${path}`, {
    method,
    headers: cookie ? { Cookie: cookie } : {},
  });
  return {
    request,
    url: new URL(request.url),
    pattern: "/split",
    params: token === undefined ? {} : { token },
    context: new RouterContextProvider(),
  };
};
const signedOut = () =>
  vi.mocked(getAuthSession).mockImplementation(async (_args, options) => {
    if (options?.ensureSignedIn === false) {
      return { user: null, accessToken: null, headers: undefined };
    }
    throw new Response(null, { status: 302, headers: { Location: SIGN_IN } });
  });
const signedIn = () =>
  vi
    .mocked(getAuthSession)
    .mockResolvedValue({ user: { id: "user_b" }, accessToken: "tok", headers: undefined });

/** The headers of an answer or of what was thrown, a Response or a `data(...)`. */
const headersOf = (answer: unknown): Headers => {
  if (answer instanceof Response) {
    return answer.headers;
  }
  if (typeof answer === "object" && answer !== null && "init" in answer) {
    return new Headers(Object(answer.init).headers);
  }
  throw new Error("expected a Response or data");
};
const thrown = (pending: Promise<unknown>) =>
  pending.then(
    () => {
      throw new Error("expected it to throw");
    },
    (error: unknown) => error,
  );
const shared = async (path = "/split") => {
  const answer = await loadSharedGroup(args(path));
  return answer.data.shared;
};

beforeEach(() => {
  forgetRootFeatures();
  signedOut();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("/split/<token>", () => {
  it("moves the secret into a cookie no script can read, and out of the address", () => {
    const calls = backend({});
    const answer = openSplitLink(args(`/split/${LINK_TOKEN}`, { cookie: "", token: LINK_TOKEN }));
    expect(answer.status).toBe(302);
    expect(answer.headers.get("Location")).toBe("/split");
    expect(answer.headers.get("Cache-Control")).toBe("no-store");
    expect(answer.headers.get("Set-Cookie")).toBe(
      `flump_split_link=${LINK_TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure`,
    );
    expect(calls).not.toHaveBeenCalled();
  });

  it.each(["short", `${LINK_TOKEN}x`, "a;b=c", ""])("drops %j, which is not a link", (token) => {
    const answer = openSplitLink(args("/split/x", { token }));
    expect(answer.headers.get("Location")).toBe("/split");
    expect(answer.headers.get("Set-Cookie")).toMatch(/^flump_split_link=; .*Max-Age=0/);
  });
});

describe("/split", () => {
  it("shows the group to somebody signed out, sending the secret in the body alone", async () => {
    const calls = backend({ ...OPENS, ...AREA_OPEN });
    const answer = await loadSharedGroup(args("/split"));
    expect(answer).toMatchObject({
      data: {
        shared: { group: SHARED_LISBON, me: null, offer: { kind: "account", groups: true } },
      },
    });
    expect(headersOf(answer).get("Cache-Control")).toBe("no-store");
    const [url, init] = calls.mock.calls.find(([input]) => String(input).endsWith("/open")) ?? [];
    expect(String(url)).not.toContain(LINK_TOKEN);
    expect(init?.body).toBe(JSON.stringify({ token: LINK_TOKEN }));
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  });

  it.each([
    [PRIYA, PRIYA],
    ["someone-else", null],
  ])("takes ?me=%s as %s", async (me, expected) => {
    backend({ ...OPENS, ...AREA_OPEN });
    expect((await shared(`/split?me=${me}`))?.me).toBe(expected);
  });

  const AREA_CLOSED = { "/features/public": { body: { features: [] } } };
  it.each([
    ["the area open", AREA_OPEN, true],
    ["the area closed", AREA_CLOSED, false],
    ["the area not known", {}, false],
  ])("offers somebody signed out what is true with %s", async (_case, area, groups) => {
    backend({ ...OPENS, ...area });
    expect((await shared())?.offer).toEqual({ kind: "account", groups });
  });

  it("goes by the reader's own areas when they are signed in", async () => {
    signedIn();
    backend({ ...OPENS, "/features": { body: { features: ["splitCosts"] } } });
    expect((await shared())?.offer).toEqual({ kind: "join", groups: true });
    forgetRootFeatures();
    backend({ ...OPENS, ...AREA_OPEN, "/features": { body: { features: [] } } });
    expect((await shared())?.offer).toBe(null);
  });

  it("offers joining to a new account that has not agreed to the terms, only while open to all", async () => {
    signedIn();
    const refused = { "/features": { status: 403, body: { error: "terms_not_accepted" } } };
    backend({ ...OPENS, ...AREA_OPEN, ...refused });
    expect((await shared())?.offer).toEqual({ kind: "join", groups: true });
    backend({ ...OPENS, ...AREA_CLOSED, ...refused });
    expect((await shared())?.offer).toBe(null);
  });

  it("is a 404 that forgets the link once it is dead", async () => {
    backend({ ...AREA_OPEN, "/split-links/open": { status: 404 } });
    const answer = await loadSharedGroup(args("/split"));
    expect(answer).toMatchObject({ data: { shared: null }, init: { status: 404 } });
    expect(headersOf(answer).get("Set-Cookie")).toMatch(/Max-Age=0/);
  });

  it.each(["", "flump_split_link=short", `other_flump_split_link=${LINK_TOKEN}`])(
    "asks the backend for no group with the cookie %j",
    async (cookie) => {
      const calls = backend(AREA_OPEN);
      expect(await loadSharedGroup(args("/split", { cookie }))).toMatchObject({
        init: { status: 404 },
      });
      expect(calls.mock.calls.some(([input]) => String(input).includes("split-links"))).toBe(false);
    },
  );

  it("keeps the link when Flump is busy, so trying again works", async () => {
    backend({ ...AREA_OPEN, "/split-links/open": { status: 429 } });
    const error = await thrown(loadSharedGroup(args("/split")));
    expect(headersOf(error).get("Set-Cookie")).toBeNull();
  });
});

describe("/split/join", () => {
  const JOIN = `/split/join?me=${PRIYA}`;

  it("asks somebody signed out to sign in before anything is read", async () => {
    const calls = backend(OPENS);
    for (const pending of [
      loadJoinGroup(args(JOIN)),
      joinGroupAction(args(JOIN, { method: "POST" })),
    ]) {
      expect(headersOf(await thrown(pending)).get("Location")).toBe(SIGN_IN);
    }
    expect(calls).not.toHaveBeenCalled();
  });

  it("names the group and the person, or goes back to choose", async () => {
    signedIn();
    backend(OPENS);
    // All that is sent: no secret, and nothing else about the group.
    expect((await loadJoinGroup(args(JOIN))).data).toEqual({ group: "Lisbon", name: "Priya" });
    const error = await thrown(loadJoinGroup(args("/split/join")));
    expect(headersOf(error).get("Location")).toBe("/split");
  });

  it("joins with the secret and the person, then opens the group and forgets the link", async () => {
    signedIn();
    const calls = backend({ "/split-links/join": { body: { groupId: LISBON.id } } });
    const answer = await joinGroupAction(args(JOIN, { method: "POST" }));
    expect(headersOf(answer).get("Location")).toBe(`/app/split-costs/${LISBON.id}`);
    expect(headersOf(answer).get("Set-Cookie")).toMatch(/Max-Age=0/);
    const [, init] = calls.mock.calls[0] ?? [];
    expect(init?.body).toBe(JSON.stringify({ token: LINK_TOKEN, personId: PRIYA }));
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok");
  });

  it.each([
    [409, "conflict", SPLIT_JOIN.taken],
    [409, "split_group_limit", SPLIT_JOIN.full],
    [404, "not_found", SPLIT_JOIN.refused],
    [429, "rate_limited", SPLIT_JOIN.busy],
  ])("says why a %i %s did not join", async (status, code, error) => {
    signedIn();
    backend({ "/split-links/join": { status, body: { code, message: "m", requestId: "r" } } });
    expect(await joinGroupAction(args(JOIN, { method: "POST" }))).toMatchObject({
      data: { error },
      init: { status },
    });
  });

  it("sends nothing without a link or a person", async () => {
    signedIn();
    const calls = backend({});
    for (const answer of [
      await joinGroupAction(args(JOIN, { method: "POST", cookie: "" })),
      await joinGroupAction(args("/split/join?me=nobody", { method: "POST" })),
    ]) {
      expect(headersOf(answer).get("Location")).toBe("/split");
    }
    expect(calls).not.toHaveBeenCalled();
  });
});
