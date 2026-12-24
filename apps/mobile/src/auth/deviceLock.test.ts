import { createAppLock, LOCK_AFTER_MS } from "./deviceLock";
import type { AppLockDeps, Authenticator } from "./deviceLock";
import { createScreenCaptureGuard } from "./screenCaptureGuard";

// expo-local-authentication's SecurityLevel: NONE 0, SECRET 1 (passcode only), BIOMETRIC_STRONG 3.
const NONE = 0;
const SECRET = 1;
const BIOMETRIC_STRONG = 3;

function harness(over: { level?: number; succeed?: boolean; monotonic?: boolean } = {}) {
  let clock = 1_000_000;
  // The phone's monotonic clock (FlumpDevice); null when a reading fails.
  let mono: number | null = 5000;
  let level = over.level ?? BIOMETRIC_STRONG;
  let succeed = over.succeed ?? true;
  const auth: Authenticator & { authenticateAsync: jest.Mock } = {
    getEnrolledLevelAsync: jest.fn(async () => level),
    authenticateAsync: jest.fn(async () => ({ success: succeed })),
  };
  const screenCapture = {
    prevent: jest.fn(async () => {}),
    allow: jest.fn(async () => {}),
  };
  const deps: AppLockDeps = {
    auth,
    screenCapture,
    now: () => clock,
    prompt: "Unlock Flump",
  };
  if (over.monotonic) {
    deps.monotonicNow = () => mono;
  }
  const lock = createAppLock(deps);
  return {
    lock,
    auth,
    screenCapture,
    advance: (ms: number) => {
      clock += ms;
    },
    setNow: (ms: number) => {
      clock = ms;
    },
    advanceMono: (ms: number) => {
      mono = mono === null ? null : mono + ms;
    },
    setMono: (ms: number | null) => {
      mono = ms;
    },
    setLevel: (next: number) => {
      level = next;
    },
    setSucceed: (next: boolean) => {
      succeed = next;
    },
  };
}

/** Away for `ms` in the background, then back. */
function awayFor(h: ReturnType<typeof harness>, ms: number) {
  h.lock.appStateChanged("background");
  h.advance(ms);
  h.lock.appStateChanged("active");
}

describe("a restored session (a cold start)", () => {
  it("is covered until the phone answers, then locked, always", async () => {
    const h = harness();
    expect(h.lock.getPhase()).toBe("checking");
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
    // Only Unlock asks the phone; starting never does.
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });

  it("fails closed when the phone cannot say whether it has a screen lock", async () => {
    const h = harness();
    jest.mocked(h.auth.getEnrolledLevelAsync).mockRejectedValueOnce(new Error("no answer"));
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("stays closed on a phone with no screen lock", async () => {
    const h = harness({ level: NONE });
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("noScreenLock");
  });

  it("starting again changes nothing once answered", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.unlock();
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("unlocked");
  });
});

describe("a sign-in typed just now", () => {
  it("opens without asking again, then locks like any other", async () => {
    const h = harness();
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("does not open a phone with no screen lock, or one that cannot answer", async () => {
    const h = harness({ level: NONE });
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("noScreenLock");
    const h2 = harness();
    jest.mocked(h2.auth.getEnrolledLevelAsync).mockRejectedValueOnce(new Error("no answer"));
    await h2.lock.signedInNow();
    expect(h2.lock.getPhase()).toBe("locked");
  });

  it("never opens an app that is already locked", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("locked");
  });
});

async function unlockedMono() {
  const h = harness({ monotonic: true });
  await h.lock.start();
  await h.lock.unlock();
  expect(h.lock.getPhase()).toBe("unlocked");
  return h;
}

/** Away with the wall clock moving `wall` and the monotonic clock `mono`. */
function away(h: ReturnType<typeof harness>, wall: number, mono: number) {
  h.lock.appStateChanged("background");
  h.advance(wall);
  h.advanceMono(mono);
  h.lock.appStateChanged("active");
}

describe("the 60 second timer with the phone's monotonic clock", () => {
  it("locks when the wall clock was set back by less than the time away", async () => {
    const h = await unlockedMono();
    away(h, 10_000, 90_000);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("locks when the monotonic clock reads lower than when the app left", async () => {
    const h = await unlockedMono();
    away(h, 10_000, -1);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("stays unlocked after 30 seconds on both clocks", async () => {
    const h = await unlockedMono();
    away(h, 30_000, 30_000);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("locks after 61 seconds on both clocks", async () => {
    const h = await unlockedMono();
    away(h, 61_000, 61_000);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("still locks on the wall clock alone when the monotonic clock is short", async () => {
    const h = await unlockedMono();
    away(h, 61_000, 10_000);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("falls back to the wall clock when a monotonic reading fails", async () => {
    const h = await unlockedMono();
    h.lock.appStateChanged("background");
    h.setMono(null);
    h.advance(30_000);
    h.lock.appStateChanged("active");
    expect(h.lock.getPhase()).toBe("unlocked");

    h.setMono(null);
    h.lock.appStateChanged("background");
    h.setMono(1_000_000);
    h.advance(10_000);
    h.lock.appStateChanged("active");
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("counts while signing in again too, once that comes to nothing", async () => {
    const h = await unlockedMono();
    const ended = h.lock.signInAgainStarted();
    away(h, 10_000, 600_000);
    expect(h.lock.getPhase()).toBe("unlocked");
    ended(false);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("with no monotonic reading on leaving but one on return, the wall clock alone decides", async () => {
    const h = await unlockedMono();
    h.setMono(null);
    h.lock.appStateChanged("background");
    h.setMono(1_000_000);
    h.advance(LOCK_AFTER_MS);
    h.lock.appStateChanged("active");
    expect(h.lock.getPhase()).toBe("locked");

    await h.lock.unlock();
    h.setMono(null);
    h.lock.appStateChanged("background");
    // A reading on return that would be backwards against any earlier one is ignored too.
    h.setMono(0);
    h.advance(LOCK_AFTER_MS - 1);
    h.lock.appStateChanged("active");
    expect(h.lock.getPhase()).toBe("unlocked");
  });
});

describe("unlock", () => {
  it("two presses ask once", async () => {
    const h = harness();
    await h.lock.start();
    await Promise.all([h.lock.unlock(), h.lock.unlock()]);
    expect(h.auth.authenticateAsync).toHaveBeenCalledTimes(1);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("an answer that arrives after a sign-out opens nothing", async () => {
    const h = harness();
    await h.lock.start();
    h.auth.authenticateAsync.mockImplementationOnce(async () => {
      h.lock.clear();
      return { success: true };
    });
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("checking");
  });

  it("a successful prompt unlocks", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.auth.authenticateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ promptMessage: "Unlock Flump", disableDeviceFallback: false }),
    );
  });

  it("a cancelled or failed prompt stays locked", async () => {
    const h = harness({ succeed: false });
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
    h.auth.authenticateAsync.mockRejectedValueOnce(new Error("system cancel"));
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("a passcode-only phone can still unlock", async () => {
    const h = harness({ level: SECRET });
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("a screen lock set since: a cancelled prompt waits for Unlock, as any other lock does", async () => {
    const h = harness({ level: NONE, succeed: false });
    await h.lock.start();
    h.setLevel(SECRET);
    await h.lock.unlock();
    expect(h.auth.authenticateAsync).toHaveBeenCalledTimes(1);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("a screen lock removed while locked fails closed: no prompt, until one is set again", async () => {
    const h = harness();
    await h.lock.start();
    h.setLevel(NONE);
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("noScreenLock");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
    h.setLevel(BIOMETRIC_STRONG);
    await h.lock.unlock();
    expect(h.auth.authenticateAsync).toHaveBeenCalledTimes(1);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("a screen lock that cannot be checked stays locked", async () => {
    const h = harness();
    await h.lock.start();
    jest.mocked(h.auth.getEnrolledLevelAsync).mockRejectedValueOnce(new Error("no module"));
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });
});

describe("the 60 second timer", () => {
  async function unlocked() {
    const h = harness();
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
    return h;
  }

  it("back within 60 seconds: still unlocked", async () => {
    const h = await unlocked();
    awayFor(h, LOCK_AFTER_MS - 1);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("back after exactly 60 seconds, or more: locked", async () => {
    const h = await unlocked();
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
    const h2 = await unlocked();
    awayFor(h2, LOCK_AFTER_MS + 1);
    expect(h2.lock.getPhase()).toBe("locked");
  });

  it("inactive alone (a notification, the app switcher) starts no timer", async () => {
    const h = await unlocked();
    h.lock.appStateChanged("inactive");
    h.advance(LOCK_AFTER_MS * 2);
    h.lock.appStateChanged("active");
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("signing in again for longer than that stays open, as it confirms the person", async () => {
    const h = await unlocked();
    const ended = h.lock.signInAgainStarted();
    awayFor(h, LOCK_AFTER_MS * 5);
    ended(true);
    expect(h.lock.getPhase()).toBe("unlocked");
    // It covers that one trip: the next is timed as any other.
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("a sign-in browser left open and closed locks, but not one closed within the minute", async () => {
    const h = await unlocked();
    const soon = h.lock.signInAgainStarted();
    awayFor(h, LOCK_AFTER_MS - 1);
    soon(false);
    expect(h.lock.getPhase()).toBe("unlocked");
    const late = h.lock.signInAgainStarted();
    awayFor(h, LOCK_AFTER_MS);
    // Back in front of the browser once more does not wipe what is due.
    awayFor(h, 0);
    late(false);
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("a sign-in that ends in the background: time away counts from it, or from leaving", async () => {
    for (const [confirmed, phase] of [
      [true, "unlocked"],
      [false, "locked"],
    ] as const) {
      const h = await unlocked();
      const ended = h.lock.signInAgainStarted();
      h.lock.appStateChanged("background");
      h.advance(LOCK_AFTER_MS);
      ended(confirmed);
      h.advance(LOCK_AFTER_MS - 1);
      h.lock.appStateChanged("active");
      expect(h.lock.getPhase()).toBe(phase);
    }
  });

  it("a sign-in that ends after a sign-out changes nothing", async () => {
    const h = await unlocked();
    const ended = h.lock.signInAgainStarted();
    awayFor(h, LOCK_AFTER_MS);
    h.lock.clear();
    ended(false);
    expect(h.lock.getPhase()).toBe("checking");
  });

  it("time spent in the phone's own unlock prompt never locks", async () => {
    const h = harness();
    await h.lock.start();
    h.auth.authenticateAsync.mockImplementationOnce(async () => {
      awayFor(h, LOCK_AFTER_MS * 2);
      return { success: true };
    });
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("each trip away is timed on its own", async () => {
    const h = await unlocked();
    awayFor(h, LOCK_AFTER_MS - 1);
    h.advance(LOCK_AFTER_MS);
    awayFor(h, 1);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("locks when the phone clock moves backwards while in the background", async () => {
    const h = await unlocked();
    h.lock.appStateChanged("background");
    h.setNow(0);
    h.lock.appStateChanged("active");
    expect(h.lock.getPhase()).toBe("locked");

    const h2 = await unlocked();
    awayFor(h2, -1);
    expect(h2.lock.getPhase()).toBe("locked");
  });

  it("stays unlocked after a small forward time under 60 seconds", async () => {
    const h = await unlocked();
    awayFor(h, 10_000);
    expect(h.lock.getPhase()).toBe("unlocked");

    awayFor(h, 0);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("locks when the clock moves backwards during a sign-in that comes to nothing", async () => {
    const h = await unlocked();
    const ended = h.lock.signInAgainStarted();
    h.lock.appStateChanged("background");
    h.setNow(0);
    h.lock.appStateChanged("active");
    ended(false);
    expect(h.lock.getPhase()).toBe("locked");
  });
});

describe("clear (sign-out, session end, deletion)", () => {
  it.each([BIOMETRIC_STRONG, NONE])("covers again with no prompt (level %d)", async (level) => {
    const h = harness({ level });
    await h.lock.start();
    h.lock.clear();
    expect(h.lock.getPhase()).toBe("checking");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });

  it("tells subscribers about each change, and the next person starts afresh", async () => {
    const h = harness();
    const seen: Array<string> = [];
    h.lock.subscribe((phase) => seen.push(phase));
    await h.lock.start();
    await h.lock.unlock();
    h.lock.clear();
    await h.lock.start();
    expect(seen).toEqual(["locked", "unlocked", "checking", "locked"]);
  });

  it("a screen lock check still pending when it runs changes nothing afterwards", async () => {
    const h = harness();
    let answer: (level: number) => void = () => undefined;
    jest.mocked(h.auth.getEnrolledLevelAsync).mockReturnValueOnce(
      new Promise<number>((resolve) => {
        answer = resolve;
      }),
    );
    const starting = h.lock.signedInNow();
    h.lock.clear();
    answer(BIOMETRIC_STRONG);
    await starting;
    expect(h.lock.getPhase()).toBe("checking");
    expect(h.screenCapture.prevent).not.toHaveBeenCalled();
  });
});

/** Which native calls were made, in order. */
const calls = (h: ReturnType<typeof harness>) =>
  [
    ...h.screenCapture.prevent.mock.invocationCallOrder.map((n) => [n, "prevent"] as const),
    ...h.screenCapture.allow.mock.invocationCallOrder.map((n) => [n, "allow"] as const),
  ]
    .sort(([a], [b]) => a - b)
    .map(([, name]) => name);

describe("screenshots and the recents card (Android's FLAG_SECURE) follow the lock", () => {
  it("a cold start blocks them before the phase leaves checking", async () => {
    const h = harness();
    const seenWhenLocked: Array<number> = [];
    h.lock.subscribe(() => seenWhenLocked.push(h.screenCapture.prevent.mock.calls.length));
    expect(calls(h)).toEqual([]);
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
    expect(calls(h)).toEqual(["prevent"]);
    // Set before anyone hears of the new phase, so before the shell can show.
    expect(seenWhenLocked).toEqual([1]);
  });

  it("a phone with no screen lock blocks them too", async () => {
    const h = harness({ level: NONE });
    await h.lock.start();
    expect(calls(h)).toEqual(["prevent"]);
  });

  it("a sign-in blocks them once; locking and unlocking again never allows", async () => {
    const h = harness();
    await h.lock.signedInNow();
    expect(calls(h)).toEqual(["prevent"]);
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
    // The return to the foreground applies the block again (S18 security review), never allows.
    expect(calls(h)).toEqual(["prevent", "prevent"]);
  });

  it.each([
    ["unlocked", true],
    ["locked", false],
  ])("clear (sign-out, session end, deletion) allows them again from %s", async (_p, unlock) => {
    const h = harness();
    await h.lock.start();
    if (unlock) {
      await h.lock.unlock();
    }
    h.lock.clear();
    expect(calls(h)).toEqual(["prevent", "allow"]);
  });

  it("a native call that fails changes nothing about the lock", async () => {
    const h = harness();
    h.screenCapture.prevent.mockRejectedValueOnce(new Error("no window"));
    h.screenCapture.allow.mockRejectedValueOnce(new Error("no window"));
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("unlocked");
    h.lock.clear();
    expect(h.lock.getPhase()).toBe("checking");
  });

  it("a refused block is tried again on the next return to the foreground while someone is signed in", async () => {
    const h = harness();
    h.screenCapture.prevent.mockRejectedValueOnce(new Error("no window"));
    await h.lock.start();
    expect(h.screenCapture.prevent).toHaveBeenCalledTimes(1);
    // A trip that changes no phase still retries.
    h.lock.appStateChanged("active");
    expect(h.screenCapture.prevent).toHaveBeenCalledTimes(2);
    await Promise.resolve();
    // Blocked now: a later return to the foreground applies it again, as a rebuilt activity drops it.
    h.lock.appStateChanged("active");
    expect(h.screenCapture.prevent).toHaveBeenCalledTimes(3);
    expect(h.screenCapture.allow).not.toHaveBeenCalled();
  });

  it("a refused block is not tried again once signed out", async () => {
    const h = harness();
    h.screenCapture.prevent.mockRejectedValueOnce(new Error("no window"));
    await h.lock.start();
    h.lock.clear();
    h.lock.appStateChanged("active");
    expect(h.screenCapture.prevent).toHaveBeenCalledTimes(1);
    expect(h.screenCapture.allow).not.toHaveBeenCalled();
  });

  it("without the module (iOS, or an older build), the lock works the same", async () => {
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => 3,
        authenticateAsync: async () => ({ success: true }),
      },
      now: () => 0,
      prompt: "u",
    });
    await lock.start();
    await lock.unlock();
    lock.clear();
    expect(lock.getPhase()).toBe("checking");
  });
});

describe("shared screenCaptureGuard integration", () => {
  it("clear releases appLock from the shared guard without dropping other held reasons", async () => {
    const prevent = jest.fn(async () => {});
    const allow = jest.fn(async () => {});
    const guard = createScreenCaptureGuard({ prevent, allow });
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => BIOMETRIC_STRONG,
        authenticateAsync: async () => ({ success: true }),
      },
      screenCapture: guard,
      now: () => 0,
      prompt: "u",
    });

    guard.hold("hideAmounts");
    await lock.start();
    expect(guard.held()).toEqual(new Set(["hideAmounts", "appLock"]));
    expect(prevent).toHaveBeenCalledTimes(1);

    lock.clear();
    expect(guard.held()).toEqual(new Set(["hideAmounts"]));
    expect(allow).not.toHaveBeenCalled();

    guard.release("hideAmounts");
    expect(allow).toHaveBeenCalledTimes(1);
  });

  it("leaves foreground forwarding for a shared guard to the session provider", async () => {
    const guard = createScreenCaptureGuard({
      prevent: jest.fn(async () => {}),
      allow: jest.fn(async () => {}),
    });
    const forwarded = jest.spyOn(guard, "appStateChanged");
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => BIOMETRIC_STRONG,
        authenticateAsync: async () => ({ success: true }),
      },
      screenCapture: guard,
      now: () => 0,
      prompt: "u",
    });

    await lock.start();
    lock.appStateChanged("background");
    lock.appStateChanged("active");
    expect(forwarded).not.toHaveBeenCalled();
  });
});
