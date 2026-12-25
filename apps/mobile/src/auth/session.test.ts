import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ServerSignOutResult } from "../data/serverSignOut";
import type { TokenResult, WorkosClient } from "../data/workos";
import { readQuery } from "./authorizeUrl";
import type { PkceCrypto } from "./pkce";
import { createSession } from "./session";
import type { AccountCheck, BrowserResult, SessionDeps } from "./session";
import type { TokenStore } from "./tokenStore";

const config = {
  authBaseUrl: "https://auth.test.invalid",
  clientId: "client_TESTONLY",
  redirectUri: "flump://auth/callback",
};
const crypto: PkceCrypto = {
  randomBytes: (n) => new Uint8Array(randomBytes(n)),
  sha256: async (text) => new Uint8Array(createHash("sha256").update(text, "ascii").digest()),
};
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
// Runtime-built test tokens: an access token with a session id, and opaque refresh tokens.
const accessFor = (sid: string) => `${b64({ alg: "none" })}.${b64({ sid })}.x`;
let counter = 0;
const newTokens = () => {
  counter += 1;
  return {
    accessToken: accessFor(`session_${counter}`),
    refreshToken: `r_${counter}_${randomUUID()}`,
  };
};

function memoryTokens(initial: string | null = null) {
  let value = initial;
  const log: Array<string> = [];
  const store: TokenStore & { peek(): string | null; log: Array<string> } = {
    read: jest.fn(async () => value),
    save: jest.fn(async (token: string) => {
      log.push("save");
      value = token;
    }),
    clear: jest.fn(async () => {
      log.push("clear");
      value = null;
      return true;
    }),
    peek: () => value,
    log,
  };
  return store;
}

interface Harness {
  deps: SessionDeps;
  tokens: ReturnType<typeof memoryTokens>;
  workos: { exchangeCode: jest.Mock; refresh: jest.Mock };
  browser: jest.Mock;
  account: jest.Mock;
  serverSignOut: jest.Mock;
}

function harness(
  over: {
    stored?: string | null;
    refresh?: () => Promise<TokenResult>;
    exchange?: (code: string, verifier: string) => Promise<TokenResult>;
    browser?: (url: string) => Promise<BrowserResult>;
    account?: () => Promise<AccountCheck>;
    serverSignOut?: (accessToken: string) => Promise<ServerSignOutResult>;
  } = {},
): Harness {
  const tokens = memoryTokens(over.stored ?? null);
  const workos = {
    exchangeCode: jest.fn(
      over.exchange ?? (async () => ({ ok: true, tokens: newTokens() }) as TokenResult),
    ),
    refresh: jest.fn(
      over.refresh ?? (async () => ({ ok: true, tokens: newTokens() }) as TokenResult),
    ),
  };
  // By default the sheet comes back with a code and the state it was given.
  const browser = jest.fn(
    over.browser ??
      (async (url: string): Promise<BrowserResult> => {
        const q = readQuery(url.split("?")[1] ?? "");
        return { type: "success", url: `flump://auth/callback?code=c1&state=${q.state}` };
      }),
  );
  const account = jest.fn(over.account ?? (async (): Promise<AccountCheck> => "ok"));
  const serverSignOut = jest.fn(
    over.serverSignOut ?? (async (): Promise<ServerSignOutResult> => "ended"),
  );
  const deps: SessionDeps = {
    config,
    crypto,
    workos: workos as unknown as WorkosClient,
    tokens,
    openBrowser: browser,
    checkAccount: account,
    endServerSession: serverSignOut,
  };
  return { deps, tokens, workos, browser, account, serverSignOut };
}

async function signedOutSession(h: Harness) {
  const session = createSession(h.deps);
  await session.restore();
  expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  return session;
}

const signedIn = () => ({ ok: true as const, tokens: newTokens() });

/** Stands in for an answer until the request is made. */
const notYet = () => undefined;

/** Lets promises run until `done` holds (a step under way has reached its next await). */
async function waitUntil(done: () => boolean) {
  for (let turn = 0; turn < 50 && !done(); turn += 1) {
    await Promise.resolve();
  }
  expect(done()).toBe(true);
}

describe("signing in with an emailed code", () => {
  it("saves the tokens and checks the account, as the browser's way in does", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    const result = signedIn();
    await session.signInWithTokens(result);
    expect(session.getState()).toEqual({ status: "signedIn" });
    expect(h.tokens.peek()).toBe(result.tokens.refreshToken);
    expect(session.getAccessToken()).toBe(result.tokens.accessToken);
    expect(h.account).toHaveBeenCalledTimes(1);
    expect(h.browser).not.toHaveBeenCalled();
  });

  it("counts as confirming who you are, so the app lock does not ask again", async () => {
    const h = harness();
    const signedInNow = jest.fn(async () => {});
    const session = await signedOutSession({ ...h, deps: { ...h.deps, signedInNow } });
    await session.signInWithTokens(signedIn());
    expect(signedInNow).toHaveBeenCalledTimes(1);
  });

  it("changes nothing while someone is signed in", async () => {
    const h = harness({ stored: "r_0" });
    const session = createSession(h.deps);
    await session.restore();
    const before = session.getAccessToken();
    await session.signInWithTokens(signedIn());
    expect(session.getAccessToken()).toBe(before);
  });

  it("forgets this phone's pass when the account is deleted, not on sign-out", async () => {
    const h = harness();
    const clearSignInPass = jest.fn(async () => {});
    const session = await signedOutSession({ ...h, deps: { ...h.deps, clearSignInPass } });
    await session.signInWithTokens(signedIn());
    await session.signOut();
    expect(clearSignInPass).not.toHaveBeenCalled();
    await session.signInWithTokens(signedIn());
    await session.accountDeleted();
    expect(clearSignInPass).toHaveBeenCalledTimes(1);
  });
});

describe("restore on launch", () => {
  it("runs the reinstall wipe once, before the first read of the store", async () => {
    const h = harness({ stored: "r_old" });
    const order: Array<string> = [];
    h.deps.beforeFirstRestore = jest.fn(async () => {
      order.push("wipe");
    });
    jest.mocked(h.tokens.read).mockImplementation(async () => {
      order.push("read");
      throw new Error("locked");
    });
    const session = createSession(h.deps);
    await session.restore();
    expect(order).toEqual(["wipe", "read"]);
    expect(session.getState()).toEqual({ status: "restoredOffline" });
    // Retry goes through restore again, but the wipe ran once: it must never clear a token that
    // this installation saved.
    await session.retry();
    expect(order).toEqual(["wipe", "read", "read"]);
    expect(h.deps.beforeFirstRestore).toHaveBeenCalledTimes(1);
  });

  it("with nothing stored, shows the sign-in screen and calls nobody", async () => {
    const h = harness();
    await signedOutSession(h);
    expect(h.workos.refresh).not.toHaveBeenCalled();
    expect(h.account).not.toHaveBeenCalled();
  });

  it("refreshes, saves the new refresh token before using the new access token, and signs in", async () => {
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    const seenAtSave: Array<string | null> = [];
    jest.mocked(h.tokens.save).mockImplementation(async () => {
      seenAtSave.push(session.getAccessToken());
    });
    await session.restore();
    expect(h.workos.refresh).toHaveBeenCalledWith("r_old");
    expect(seenAtSave).toEqual([null]);
    expect(session.getAccessToken()).not.toBeNull();
    expect(session.getState()).toEqual({ status: "signedIn" });
  });

  it("a rejected refresh clears the device once and ends the session", async () => {
    const h = harness({
      stored: "r_old",
      refresh: async () => ({ ok: false, reason: "rejected" }),
    });
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status: "sessionEnded" });
    expect(h.tokens.peek()).toBeNull();
    expect(h.tokens.log).toEqual(["clear"]);
    expect(session.getAccessToken()).toBeNull();
  });

  it("no network keeps the refresh token and never ends the session", async () => {
    const h = harness({
      stored: "r_old",
      refresh: async () => ({ ok: false, reason: "unavailable" }),
    });
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status: "restoredOffline" });
    expect(h.tokens.peek()).toBe("r_old");
    expect(h.tokens.clear).not.toHaveBeenCalled();
  });

  it.each<[AccountCheck, string]>([
    ["terms-not-accepted", "termsRequired"],
    ["unavailable", "restoredOffline"],
  ])("an account check of %s goes to %s and keeps the token", async (check, status) => {
    const h = harness({ stored: "r_old", account: async () => check });
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status });
    expect(h.tokens.peek()).not.toBeNull();
  });

  it("a fresh token the API refuses ends the session and clears the device", async () => {
    const h = harness({ stored: "r_old", account: async () => "unauthorised" });
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status: "sessionEnded" });
    expect(h.tokens.peek()).toBeNull();
    expect(session.getAccessToken()).toBeNull();
  });

  it("a store that cannot be read yet (a locked iPhone) keeps the session and calls nobody", async () => {
    const h = harness({ stored: "r_old" });
    jest.mocked(h.tokens.read).mockRejectedValueOnce(new Error("locked"));
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status: "restoredOffline" });
    expect(h.tokens.clear).not.toHaveBeenCalled();
    expect(h.workos.refresh).not.toHaveBeenCalled();
  });

  it("a token the store can never read: offline, kept, and Sign out from there clears it", async () => {
    const h = harness({ stored: "r_unreadable" });
    jest.mocked(h.tokens.read).mockRejectedValue(new Error("cannot decrypt"));
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status: "restoredOffline" });
    expect(h.tokens.peek()).toBe("r_unreadable");
    await session.signOut();
    expect(h.tokens.clear).toHaveBeenCalledTimes(1);
    expect(h.tokens.peek()).toBeNull();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("retry from offline tries again and signs in", async () => {
    let online = false;
    const h = harness({
      stored: "r_old",
      refresh: async () =>
        online ? { ok: true, tokens: newTokens() } : { ok: false, reason: "unavailable" },
    });
    const session = createSession(h.deps);
    await session.restore();
    const seen: Array<string> = [];
    session.subscribe((s) => seen.push(s.status));
    online = true;
    await session.retry();
    expect(seen).toEqual(["loading", "signedIn"]);
  });
});

describe("sign-in", () => {
  it("sends an S256 challenge and the state, and exchanges with the matching verifier", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    const url = h.browser.mock.calls[0]?.[0] as string;
    const q = readQuery(url.split("?")[1] ?? "");
    expect(h.browser.mock.calls[0]?.[1]).toBe("flump://auth/callback");
    expect(q.code_challenge_method).toBe("S256");
    const [code, verifier] = h.workos.exchangeCode.mock.calls[0] as [string, string];
    expect(code).toBe("c1");
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(q.code_challenge);
    expect(session.getState()).toEqual({ status: "signedIn" });
    expect(h.tokens.peek()).toMatch(/^r_/);
  });

  it("each sign-in uses a new verifier and state", async () => {
    const h = harness({ browser: async () => ({ type: "closed" }) });
    const session = await signedOutSession(h);
    await session.signIn();
    await session.signIn();
    const [first, second] = h.browser.mock.calls.map(([url]) =>
      readQuery(String(url).split("?")[1] ?? ""),
    );
    expect(first?.state).not.toBe(second?.state);
    expect(first?.code_challenge).not.toBe(second?.code_challenge);
  });

  it("Create account opens the sign-up page", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn("sign-up");
    expect(readQuery(String(h.browser.mock.calls[0]?.[0]).split("?")[1] ?? "").screen_hint).toBe(
      "sign-up",
    );
  });

  it("closing the sheet returns to the screen with no message and no exchange", async () => {
    const h = harness({ browser: async () => ({ type: "closed" }) });
    const session = await signedOutSession(h);
    await session.signIn();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
    expect(h.workos.exchangeCode).not.toHaveBeenCalled();
  });

  it("refuses a state mismatch before any exchange", async () => {
    const h = harness({
      browser: async () => ({ type: "success", url: "flump://auth/callback?code=c1&state=forged" }),
    });
    const session = await signedOutSession(h);
    await session.signIn();
    expect(session.getState()).toEqual({ status: "signedOut", notice: "failed" });
    expect(h.workos.exchangeCode).not.toHaveBeenCalled();
    expect(h.tokens.save).not.toHaveBeenCalled();
  });

  it("access denied shows the denied message", async () => {
    const h = harness({
      browser: async (url) => {
        const q = readQuery(url.split("?")[1] ?? "");
        return {
          type: "success",
          url: `flump://auth/callback?error=access_denied&state=${q.state}`,
        };
      },
    });
    const session = await signedOutSession(h);
    await session.signIn();
    expect(session.getState()).toEqual({ status: "signedOut", notice: "denied" });
  });

  it.each([
    ["rejected", "failed"],
    ["unavailable", "unavailable"],
  ] as const)("a %s exchange shows %s and stores nothing", async (reason, notice) => {
    const h = harness({ exchange: async () => ({ ok: false, reason }) });
    const session = await signedOutSession(h);
    await session.signIn();
    expect(session.getState()).toEqual({ status: "signedOut", notice });
    expect(h.tokens.save).not.toHaveBeenCalled();
  });

  it("terms not agreed: Try again checks the account again, and agreeing signs in", async () => {
    let check: AccountCheck = "terms-not-accepted";
    const h = harness({ stored: "r_old", account: async () => check });
    const session = createSession(h.deps);
    await session.restore();
    expect(session.getState()).toEqual({ status: "termsRequired" });
    check = "ok";
    await session.retry();
    expect(session.getState()).toEqual({ status: "signedIn" });
  });

  it("a second press while signing in opens nothing more", async () => {
    let finish: (r: BrowserResult) => void = () => {};
    const h = harness({
      browser: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });
    const session = await signedOutSession(h);
    const first = session.signIn();
    await session.signIn();
    while (h.browser.mock.calls.length === 0) {
      await new Promise((r) => {
        setImmediate(r);
      });
    }
    finish({ type: "closed" });
    await first;
    expect(h.browser).toHaveBeenCalledTimes(1);
  });

  it("a store that refuses the token leaves nothing half signed in", async () => {
    const h = harness();
    jest.mocked(h.tokens.save).mockRejectedValue(new Error("keystore"));
    const session = await signedOutSession(h);
    await session.signIn();
    expect(session.getState()).toEqual({ status: "signedOut", notice: "failed" });
    expect(session.getAccessToken()).toBeNull();
    expect(h.tokens.clear).toHaveBeenCalled();
  });
});

describe("refresh", () => {
  it("ten callers at once cause one refresh", async () => {
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    await session.restore();
    h.workos.refresh.mockClear();
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => session.refresh()));
    expect(outcomes).toEqual(Array(10).fill("refreshed"));
    expect(h.workos.refresh).toHaveBeenCalledTimes(1);
  });

  it("uses each refresh token once: the second refresh sends the replacement", async () => {
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    await session.restore();
    const replaced = h.tokens.peek();
    await session.refresh();
    expect(h.workos.refresh.mock.calls.map(([t]) => t)).toEqual(["r_old", replaced]);
  });

  it("a rejected refresh while signed in ends the session; no network does not", async () => {
    let reason: "rejected" | "unavailable" = "unavailable";
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    await session.restore();
    h.workos.refresh.mockImplementation(async () => ({ ok: false, reason }));
    expect(await session.refresh()).toBe("retryable");
    expect(session.getState()).toEqual({ status: "signedIn" });
    reason = "rejected";
    expect(await session.refresh()).toBe("ended");
    expect(session.getState()).toEqual({ status: "sessionEnded" });
    expect(h.tokens.peek()).toBeNull();
  });

  it("a store that refuses the new refresh token reports retryable, not refreshed", async () => {
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    await session.restore();
    const before = session.getAccessToken();
    jest.mocked(h.tokens.save).mockRejectedValue(new Error("keystore"));
    expect(await session.refresh()).toBe("retryable");
    expect(session.getAccessToken()).toBe(before);
  });
});

describe("sign-out", () => {
  it("a refresh still in flight when the person signs out saves nothing afterwards", async () => {
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    await session.restore();
    let answer: (r: TokenResult) => void = () => {};
    h.workos.refresh.mockImplementation(
      () =>
        new Promise<TokenResult>((resolve) => {
          answer = resolve;
        }),
    );
    const pending = session.refresh();
    while (h.workos.refresh.mock.calls.length < 2) {
      await new Promise((r) => {
        setImmediate(r);
      });
    }
    await session.signOut();
    answer({ ok: true, tokens: newTokens() });
    expect(await pending).toBe("ended");
    expect(h.tokens.peek()).toBeNull();
    expect(session.getAccessToken()).toBeNull();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("a rejected refresh that lands after sign-out does not show Session ended", async () => {
    const h = harness({ stored: "r_old" });
    const session = createSession(h.deps);
    await session.restore();
    let answer: (r: TokenResult) => void = () => {};
    h.workos.refresh.mockImplementation(
      () =>
        new Promise<TokenResult>((resolve) => {
          answer = resolve;
        }),
    );
    const pending = session.refresh();
    while (h.workos.refresh.mock.calls.length < 2) {
      await new Promise((r) => {
        setImmediate(r);
      });
    }
    await session.signOut();
    answer({ ok: false, reason: "rejected" });
    await pending;
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("clears the device and shows signed out before any network, then revokes on the server with the held token", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    const held = session.getAccessToken();
    h.browser.mockClear();
    const atCall: Array<{ stored: string | null; access: string | null; status: string }> = [];
    h.serverSignOut.mockImplementation(async () => {
      atCall.push({
        stored: h.tokens.peek(),
        access: session.getAccessToken(),
        status: session.getState().status,
      });
      return "ended";
    });
    await session.signOut();
    expect(atCall).toEqual([{ stored: null, access: null, status: "signedOut" }]);
    expect(h.serverSignOut).toHaveBeenCalledTimes(1);
    expect(h.serverSignOut).toHaveBeenCalledWith(held);
    // No browser on either platform: the stuck Custom Tab of the S2a design cannot happen.
    expect(h.browser).not.toHaveBeenCalled();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("drops the access token before anything hears of the sign-out, and a refresh then brings none back", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    const atSigningOut: Array<{ access: string | null; refresh: Promise<unknown> }> = [];
    session.subscribe((state) => {
      if (state.status === "signingOut") {
        // A request answered 401 now asks for a refresh, as `@flump/api-client` does.
        atSigningOut.push({ access: session.getAccessToken(), refresh: session.refresh() });
      }
    });
    h.workos.refresh.mockClear();
    await session.signOut();
    expect(atSigningOut).toHaveLength(1);
    expect(atSigningOut[0]?.access).toBeNull();
    await expect(atSigningOut[0]?.refresh).resolves.toBe("ended");
    expect(h.workos.refresh).not.toHaveBeenCalled();
    expect(session.getAccessToken()).toBeNull();
  });

  it("a refresh started before sign-out that answers during it puts no token back", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    let answer: (result: TokenResult) => void = notYet;
    h.workos.refresh.mockImplementationOnce(
      () =>
        new Promise<TokenResult>((resolve) => {
          answer = resolve;
        }),
    );
    // A request answered 401 while the person was still signed in: the refresh is with WorkOS.
    const refreshing = session.refresh();
    await waitUntil(() => h.workos.refresh.mock.calls.length === 1);
    // Sign-out starts, and is still reading the stored token when WorkOS answers.
    let storeRead: (token: string | null) => void = notYet;
    jest.mocked(h.tokens.read).mockImplementationOnce(
      () =>
        new Promise<string | null>((resolve) => {
          storeRead = resolve;
        }),
    );
    jest.mocked(h.tokens.save).mockClear();
    const signingOut = session.signOut();
    expect(session.getState().status).toBe("signingOut");
    answer(signedIn());
    await expect(refreshing).resolves.toBe("ended");
    expect(session.getAccessToken()).toBeNull();
    expect(h.tokens.save).not.toHaveBeenCalled();
    storeRead(h.tokens.peek());
    await signingOut;
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
    expect(session.getAccessToken()).toBeNull();
  });

  it("drops nothing when nobody is signed in yet (still loading)", async () => {
    let checked: (account: AccountCheck) => void = notYet;
    const h = harness({
      stored: "r_0",
      account: () =>
        new Promise<AccountCheck>((resolve) => {
          checked = resolve;
        }),
    });
    const session = createSession(h.deps);
    // The stored token has been refreshed, and the account check is out: still loading.
    const restoring = session.restore();
    await waitUntil(() => h.account.mock.calls.length === 1);
    expect(session.getState().status).toBe("loading");
    const access = session.getAccessToken();
    expect(access).not.toBeNull();
    await session.signOut();
    expect(session.getAccessToken()).toBe(access);
    checked("ok");
    await restoring;
    expect(session.getState()).toEqual({ status: "signedIn" });
    expect(session.getAccessToken()).toBe(access);
    expect(h.serverSignOut).not.toHaveBeenCalled();
  });

  it("an expired access token: one refresh in memory, never saved, then one more try with the new token", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    const storedAtSignOut = h.tokens.peek();
    const fresh = newTokens();
    h.workos.refresh.mockResolvedValue({ ok: true, tokens: fresh });
    h.serverSignOut.mockResolvedValueOnce("unauthorised").mockResolvedValueOnce("ended");
    jest.mocked(h.tokens.save).mockClear();
    await session.signOut();
    expect(h.workos.refresh).toHaveBeenCalledTimes(1);
    expect(h.workos.refresh).toHaveBeenCalledWith(storedAtSignOut);
    expect(h.serverSignOut).toHaveBeenCalledTimes(2);
    expect(h.serverSignOut).toHaveBeenLastCalledWith(fresh.accessToken);
    expect(h.tokens.save).not.toHaveBeenCalled();
    expect(h.tokens.peek()).toBeNull();
    expect(session.getAccessToken()).toBeNull();
  });

  it.each<ServerSignOutResult>(["ended", "unavailable"])(
    "a server answer of %s is final: no refresh, no second call",
    async (answer) => {
      const h = harness();
      const session = await signedOutSession(h);
      await session.signIn();
      h.serverSignOut.mockResolvedValue(answer);
      await session.signOut();
      expect(h.serverSignOut).toHaveBeenCalledTimes(1);
      expect(h.workos.refresh).not.toHaveBeenCalled();
      expect(session.getState()).toEqual({ status: "signedOut", notice: null });
    },
  );

  it("a refresh that fails after a 401 ends the attempt quietly", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    h.serverSignOut.mockResolvedValue("unauthorised");
    h.workos.refresh.mockResolvedValue({ ok: false, reason: "rejected" });
    await session.signOut();
    expect(h.serverSignOut).toHaveBeenCalledTimes(1);
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("works with no network: a throwing server call still leaves the device clear and signed out", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    h.serverSignOut.mockRejectedValue(new Error("offline"));
    await expect(session.signOut()).resolves.toBeUndefined();
    expect(h.tokens.peek()).toBeNull();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("from the terms screen signs out the same way, revoke included", async () => {
    const h = harness({ account: async () => "terms-not-accepted" });
    const session = await signedOutSession(h);
    await session.signIn();
    await session.signOut();
    expect(h.serverSignOut).toHaveBeenCalledTimes(1);
    expect(h.tokens.peek()).toBeNull();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("offline with no access token: tries the stored refresh token once, and with no answer calls nothing", async () => {
    const h = harness({
      stored: "r_old",
      refresh: async () => ({ ok: false, reason: "unavailable" }),
    });
    const session = createSession(h.deps);
    await session.restore();
    h.workos.refresh.mockClear();
    await session.signOut();
    expect(h.workos.refresh).toHaveBeenCalledTimes(1);
    expect(h.workos.refresh).toHaveBeenCalledWith("r_old");
    expect(h.serverSignOut).not.toHaveBeenCalled();
    expect(h.browser).not.toHaveBeenCalled();
    expect(h.tokens.peek()).toBeNull();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });

  it("a store that cannot be read at sign-out still clears, and the access token alone is used", async () => {
    const h = harness();
    const session = await signedOutSession(h);
    await session.signIn();
    jest.mocked(h.tokens.read).mockRejectedValue(new Error("locked"));
    h.serverSignOut.mockResolvedValue("unauthorised");
    await session.signOut();
    expect(h.tokens.clear).toHaveBeenCalled();
    expect(h.workos.refresh).not.toHaveBeenCalled();
    expect(session.getState()).toEqual({ status: "signedOut", notice: null });
  });
});

function watched(h: Harness) {
  const cleared = jest.fn<void, [boolean]>();
  const session = createSession({ ...h.deps, clearSplitLink: cleared });
  /** How many clears had run as each state was heard. */
  const heard: Array<[string, number]> = [];
  session.subscribe((state) => heard.push([state.status, cleared.mock.calls.length]));
  return { session, cleared, heard };
}

describe("the Group expenses link", () => {
  it("goes before a session that ends is heard of, so its group never shows in between", async () => {
    const h = harness({ stored: "r" });
    const { session, cleared, heard } = watched(h);
    await session.restore();
    expect(cleared).not.toHaveBeenCalled();
    h.workos.refresh.mockResolvedValue({ ok: false, reason: "rejected" });
    await session.refresh();
    expect(cleared.mock.calls).toEqual([[false]]);
    expect(heard.at(-1)).toEqual(["sessionEnded", 1]);
  });

  it("a session found to be over as the app starts keeps the link that opened it", async () => {
    const h = harness({ stored: "r", refresh: async () => ({ ok: false, reason: "rejected" }) });
    const { session, cleared } = watched(h);
    await session.restore();
    expect(session.getState()).toEqual({ status: "sessionEnded" });
    expect(cleared.mock.calls).toEqual([[true]]);
  });

  it("goes first at sign-out and on deletion, and stays on a launch with nobody signed in", async () => {
    const out = watched(harness({ stored: "r" }));
    await out.session.restore();
    await out.session.signOut();
    expect(out.cleared.mock.calls).toEqual([[false]]);
    expect(out.heard).toContainEqual(["signingOut", 1]);

    const deleted = watched(harness({ stored: "r" }));
    await deleted.session.restore();
    await deleted.session.accountDeleted();
    expect(deleted.cleared.mock.calls).toEqual([[false]]);
    expect(deleted.heard).toContainEqual(["accountDeleted", 1]);

    const nobody = watched(harness());
    await nobody.session.restore();
    expect(nobody.cleared).not.toHaveBeenCalled();
  });
});
