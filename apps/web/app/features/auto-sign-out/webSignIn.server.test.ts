// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { LONGEST_MS, TELL_EVERY_MS, UNUSED_MS } from "./signInLimits";
import {
  checkWebSignIn,
  readWebSignIn,
  startWebSignIn,
  stateOf,
  withSignInLifetimes,
  writeWebSignIn,
} from "./webSignIn.server";
import type { WebSignIn } from "./webSignIn.server";

const URL_ = "http://localhost:3000/app";
const NOW = new Date("2026-12-26T09:00:00Z").getTime();
const WHO = { userId: "u1", sessionId: "s1" };
const MINUTE = 60_000;

const requestWith = (cookies: Array<string>, headers: Record<string, string> = {}) =>
  new Request(URL_, {
    headers: { ...headers, Cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") },
  });

const record = (changes: Partial<WebSignIn> = {}) =>
  writeWebSignIn(new Request(URL_), {
    ...WHO,
    startedAt: NOW,
    usedAt: NOW,
    isKept: false,
    ...changes,
  });

interface CheckOptions {
  isOpen?: boolean;
  who?: typeof WHO;
  headers?: Record<string, string>;
}
const check = async (
  changes: Partial<WebSignIn>,
  { isOpen = true, who = WHO, headers = {} }: CheckOptions = {},
) =>
  checkWebSignIn(
    requestWith([await record(changes), ...(isOpen ? ["flump_open=1"] : [])], headers),
    who,
  );

const tokenFor = (sid: string) =>
  `h.${Buffer.from(JSON.stringify({ sid })).toString("base64url")}.s`;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubEnv("WORKOS_COOKIE_PASSWORD", "p".repeat(32));
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("checkWebSignIn", () => {
  it.each([
    ["just used", {}, true, null],
    [
      "at 15 minutes unused, while the page may not have told yet",
      { usedAt: NOW - UNUSED_MS },
      true,
      null,
    ],
    ["at 16 minutes unused", { usedAt: NOW - UNUSED_MS - TELL_EVERY_MS }, true, "unused"],
    ["with its last tab closed", {}, false, "closed"],
    ["just under 12 hours", { startedAt: NOW - LONGEST_MS + 1 }, true, null],
    ["at 12 hours, however lately used", { startedAt: NOW - LONGEST_MS }, true, "longest"],
  ])("%s", async (_name, changes, isOpen, why) => {
    const checked = await check(changes, { isOpen });
    expect("why" in checked ? checked.why : null).toBe(why);
    expect(checked.ended).toBe(why !== null);
  });

  it("applies none of them where the person keeps this browser signed in", async () => {
    const old = { isKept: true, startedAt: NOW - 3 * LONGEST_MS, usedAt: NOW - 2 * LONGEST_MS };
    expect(await check(old, { isOpen: false })).toMatchObject({ ended: false, cookies: [] });
  });

  it("ends a sign-in with no record, a changed one, or another session's or person's", async () => {
    const ended = { ended: true, why: null };
    const [value = ""] = (await record()).split(";");
    const changed = `${value.slice(0, -3)}abc`;
    expect(await checkWebSignIn(requestWith(["flump_open=1"]), WHO)).toEqual(ended);
    expect(await checkWebSignIn(requestWith([changed, "flump_open=1"]), WHO)).toEqual(ended);
    expect(await check({}, { who: { ...WHO, sessionId: "s2" } })).toEqual(ended);
    expect(await check({}, { who: { ...WHO, userId: "u2" } })).toEqual(ended);
  });

  it("counts opening a page as use, and nothing else that a page asks for", async () => {
    const changes = { usedAt: NOW - 2 * MINUTE };
    const page = await check(changes, { headers: { "Sec-Fetch-Dest": "document" } });
    expect(page).toMatchObject({ ended: false, signIn: { usedAt: NOW } });
    expect("cookies" in page && page.cookies).toHaveLength(1);
    const request = await check(changes, { headers: { "Sec-Fetch-Dest": "empty" } });
    expect(request).toMatchObject({ ended: false, signIn: changes, cookies: [] });
  });
});

const startAs = async (userId: string, last: Partial<WebSignIn>) => {
  const cookies = await startWebSignIn(requestWith([await record(last)]), {
    userId,
    accessToken: tokenFor("s9"),
  });
  return readWebSignIn(requestWith(cookies));
};

describe("startWebSignIn", () => {
  it("starts the clock now, with a tab open", async () => {
    const cookies = await startWebSignIn(new Request(URL_), {
      userId: "u1",
      accessToken: tokenFor("s9"),
    });
    expect(await readWebSignIn(requestWith(cookies))).toEqual({
      userId: "u1",
      sessionId: "s9",
      startedAt: NOW,
      usedAt: NOW,
      isKept: false,
    });
    expect(cookies[0]).toContain("HttpOnly");
    expect(cookies[0]).not.toMatch(/max-age|expires/i);
    expect(cookies[1]).toBe("flump_open=1; Path=/; SameSite=Lax");
  });

  it("keeps the choice to stay signed in for the same person only", async () => {
    expect(await startAs("u1", { isKept: true })).toMatchObject({ isKept: true });
    expect(await startAs("u2", { isKept: true })).toMatchObject({ isKept: false });
    expect(await startAs("u1", { isKept: false })).toMatchObject({ isKept: false });
  });

  it("uses a name over https that no other site of the domain can set", async () => {
    const cookie = await writeWebSignIn(new Request("https://app.flump.test/"), {
      ...WHO,
      startedAt: NOW,
      usedAt: NOW,
      isKept: true,
    });
    expect(cookie).toMatch(/^__Host-flump_web_sign_in=/);
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Max-Age=1209600");
  });
});

describe("stateOf", () => {
  it("says how long is left of the 12 hours", () => {
    const signIn = { ...WHO, startedAt: NOW - LONGEST_MS + 5000, usedAt: NOW, isKept: false };
    expect(stateOf(signIn)).toEqual({ isKept: false, endsInMs: 5000 });
  });
});

const answer = (cookies: Array<string>) => {
  const headers = new Headers();
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response("ok", { headers });
};

describe("withSignInLifetimes", () => {
  const SESSION = "wos-session=sealed; Max-Age=1209600; Path=/; HttpOnly; SameSite=Lax";
  const PRESENCE = "flump_has_session=1; Path=/; SameSite=Lax; Max-Age=1209600";
  const OTHER = "flump_split_link=x; Path=/; Max-Age=604800";
  it("lets the session cookies go with the browser", async () => {
    const response = await withSignInLifetimes(
      requestWith([await record()]),
      answer([SESSION, PRESENCE, OTHER]),
    );
    expect(response.headers.getSetCookie()).toEqual([
      "wos-session=sealed; Path=/; HttpOnly; SameSite=Lax",
      "flump_has_session=1; Path=/; SameSite=Lax",
      OTHER,
    ]);
  });

  it("leaves them their 14 days where the person keeps this browser signed in", async () => {
    const kept = await record({ isKept: true });
    const before = await withSignInLifetimes(requestWith([kept]), answer([SESSION]));
    expect(before.headers.getSetCookie()).toEqual([SESSION]);
    const now = await withSignInLifetimes(requestWith([await record()]), answer([SESSION, kept]));
    expect(now.headers.getSetCookie()).toEqual([SESSION, kept]);
  });

  it("follows the choice this answer sets over the one the request came with", async () => {
    const isOff = await record();
    const response = await withSignInLifetimes(
      requestWith([await record({ isKept: true })]),
      answer([SESSION, isOff]),
    );
    expect(response.headers.getSetCookie()[0]).not.toContain("Max-Age");
  });

  it("still removes a cookie, and passes an answer that sets neither through", async () => {
    for (const end of ["Max-Age=0", "Expires=Thu, 01 Jan 1970 00:00:00 GMT"]) {
      const removing = answer([`wos-session=; Path=/; ${end}; HttpOnly`]);
      expect(await withSignInLifetimes(requestWith([]), removing)).toBe(removing);
    }
  });
});
