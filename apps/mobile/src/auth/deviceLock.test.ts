import { DEVICE_LOCK_KEY } from "../device/storageKeys";
import { createAppLock, LOCK_AFTER_MS } from "./deviceLock";
import type { AppLockDeps, Authenticator } from "./deviceLock";
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { SecureStoreLike } from "./tokenStore";

// expo-local-authentication's SecurityLevel: NONE 0, SECRET 1 (passcode only), BIOMETRIC_STRONG 3.
const NONE = 0;
const SECRET = 1;
const BIOMETRIC_STRONG = 3;

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const store: SecureStoreLike & { values: Map<string, string> } = {
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
    values,
  };
  return store;
}

function harness(
  over: { flag?: string; level?: number; succeed?: boolean; monotonic?: boolean } = {},
) {
  let clock = 1_000_000;
  // The phone's monotonic clock (FlumpDevice); null when a reading fails.
  let mono: number | null = 5000;
  let level = over.level ?? BIOMETRIC_STRONG;
  let succeed = over.succeed ?? true;
  let exempt = false;
  const store = memoryStore(over.flag ? { [DEVICE_LOCK_KEY]: over.flag } : {});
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
    store,
    screenCapture,
    accessible: 7,
    now: () => clock,
    isExempt: () => exempt,
    prompts: { unlock: "Unlock Flump", turnOn: "Turn on", turnOff: "Turn off" },
  };
  if (over.monotonic) {
    deps.monotonicNow = () => mono;
  }
  const lock = createAppLock(deps);
  return {
    lock,
    auth,
    store,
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
    setExempt: (next: boolean) => {
      exempt = next;
    },
  };
}

/** Away for `ms` in the background, then back. */
function awayFor(h: ReturnType<typeof harness>, ms: number) {
  h.lock.appStateChanged("background");
  h.advance(ms);
  h.lock.appStateChanged("active");
}

describe("app lock on a cold start", () => {
  it("is off when the flag is absent, and asks for nothing", async () => {
    const h = harness();
    expect(h.lock.getPhase()).toBe("checking");
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("off");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });

  it("locks when the flag is on", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
    // Only Unlock asks the phone; starting never does.
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });

  it.each(["", "true", "ON"])("only the exact value on counts: %j is off", async (flag) => {
    const h = harness({ flag });
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("off");
  });

  it("fails closed when the flag cannot be read", async () => {
    const h = harness();
    jest.mocked(h.store.getItemAsync).mockRejectedValueOnce(new Error("locked keychain"));
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("with the flag on and the phone's screen lock removed, offers only sign-out", async () => {
    const h = harness({ flag: "on", level: NONE });
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("noScreenLock");
  });
});

async function unlockedMono() {
  const h = harness({ flag: "on", monotonic: true });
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

  it("keeps the sign-in browser exemption", async () => {
    const h = await unlockedMono();
    h.setExempt(true);
    away(h, 10_000, 600_000);
    expect(h.lock.getPhase()).toBe("unlocked");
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

  it("keeps the phone-prompt exemption: a cancelled prompt away for long stays unlocked", async () => {
    const h = await unlockedMono();
    h.auth.authenticateAsync.mockImplementationOnce(async () => {
      away(h, 10_000, 600_000);
      return { success: false };
    });
    expect(await h.lock.turnOff()).toBe("cancelled");
    expect(h.lock.getPhase()).toBe("unlocked");
    // The next trip away is timed on its own, on both clocks.
    away(h, 10_000, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
  });
});

describe("unlock", () => {
  it("a successful prompt unlocks", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.auth.authenticateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ promptMessage: "Unlock Flump", disableDeviceFallback: false }),
    );
  });

  it("a cancelled or failed prompt stays locked", async () => {
    const h = harness({ flag: "on", succeed: false });
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
    h.auth.authenticateAsync.mockRejectedValueOnce(new Error("system cancel"));
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
  });

  it("a passcode-only phone can still unlock", async () => {
    const h = harness({ flag: "on", level: SECRET });
    await h.lock.start();
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("a screen lock removed while locked fails closed: no prompt, sign-out only", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    h.setLevel(NONE);
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("noScreenLock");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
    // Unlock does nothing from there: only signing out leaves it.
    h.setLevel(BIOMETRIC_STRONG);
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("noScreenLock");
  });

  it("a screen lock that cannot be checked stays locked", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    jest.mocked(h.auth.getEnrolledLevelAsync).mockRejectedValueOnce(new Error("no module"));
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });
});

describe("the 60 second timer", () => {
  async function unlocked() {
    const h = harness({ flag: "on" });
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

  it("time spent in the sign-in browser never locks", async () => {
    const h = await unlocked();
    h.setExempt(true);
    awayFor(h, LOCK_AFTER_MS * 5);
    h.setExempt(false);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("time spent in the phone's own unlock prompt never locks", async () => {
    const h = await unlocked();
    h.auth.authenticateAsync.mockImplementationOnce(async () => {
      awayFor(h, LOCK_AFTER_MS * 2);
      return { success: true };
    });
    expect(await h.lock.turnOff()).toBe("off");
    expect(h.lock.getPhase()).toBe("off");
  });

  it("does nothing while the lock is off", async () => {
    const h = harness();
    await h.lock.start();
    awayFor(h, LOCK_AFTER_MS * 2);
    expect(h.lock.getPhase()).toBe("off");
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

  it("keeps the sign-in browser and phone prompt exemptions even when the clock moves backwards", async () => {
    const h = await unlocked();
    h.setExempt(true);
    h.lock.appStateChanged("background");
    h.setNow(0);
    h.lock.appStateChanged("active");
    h.setExempt(false);
    expect(h.lock.getPhase()).toBe("unlocked");

    const h2 = await unlocked();
    h2.auth.authenticateAsync.mockImplementationOnce(async () => {
      h2.lock.appStateChanged("background");
      h2.setNow(0);
      h2.lock.appStateChanged("active");
      return { success: false };
    });
    expect(await h2.lock.turnOff()).toBe("cancelled");
    expect(h2.lock.getPhase()).toBe("unlocked");
  });
});

describe("turning it on and off", () => {
  it("turning on asks the phone first, then stores the flag", async () => {
    const h = harness();
    await h.lock.start();
    h.auth.authenticateAsync.mockImplementationOnce(async () => {
      expect(h.store.values.get(DEVICE_LOCK_KEY)).toBeUndefined();
      return { success: true };
    });
    expect(await h.lock.turnOn()).toBe("on");
    expect(h.store.values.get(DEVICE_LOCK_KEY)).toBe("on");
    expect(h.store.setItemAsync).toHaveBeenCalledWith(DEVICE_LOCK_KEY, "on", {
      keychainAccessible: 7,
    });
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("a cancelled confirmation leaves it off and stores nothing", async () => {
    const h = harness({ succeed: false });
    await h.lock.start();
    expect(await h.lock.turnOn()).toBe("cancelled");
    expect(h.store.values.has(DEVICE_LOCK_KEY)).toBe(false);
    expect(h.lock.getPhase()).toBe("off");
  });

  it("cannot be turned on without a screen lock, and asks nothing", async () => {
    const h = harness({ level: NONE });
    await h.lock.start();
    expect(await h.lock.availability()).toBe("noScreenLock");
    expect(await h.lock.turnOn()).toBe("noScreenLock");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
    expect(h.store.values.has(DEVICE_LOCK_KEY)).toBe(false);
  });

  it("availability is available with a passcode or biometrics", async () => {
    expect(await harness({ level: SECRET }).lock.availability()).toBe("available");
    expect(await harness({ level: BIOMETRIC_STRONG }).lock.availability()).toBe("available");
  });

  it("turning off asks first; cancelled keeps the flag", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    await h.lock.unlock();
    h.setSucceed(false);
    expect(await h.lock.turnOff()).toBe("cancelled");
    expect(h.store.values.get(DEVICE_LOCK_KEY)).toBe("on");
    h.setSucceed(true);
    expect(await h.lock.turnOff()).toBe("off");
    expect(h.store.values.has(DEVICE_LOCK_KEY)).toBe(false);
    expect(h.lock.getPhase()).toBe("off");
  });

  it("a store that refuses the flag leaves it off", async () => {
    const h = harness();
    await h.lock.start();
    jest.mocked(h.store.setItemAsync).mockRejectedValueOnce(new Error("full"));
    expect(await h.lock.turnOn()).toBe("failed");
    expect(h.lock.getPhase()).toBe("off");
  });
});

describe("clear (sign-out, session end, deletion)", () => {
  it("removes the flag and switches the lock off with no prompt", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    await h.lock.clear();
    expect(h.store.values.has(DEVICE_LOCK_KEY)).toBe(false);
    expect(h.lock.getPhase()).toBe("off");
    expect(h.auth.authenticateAsync).not.toHaveBeenCalled();
  });

  it("from the no-screen-lock dead end too", async () => {
    const h = harness({ flag: "on", level: NONE });
    await h.lock.start();
    await h.lock.clear();
    expect(h.lock.getPhase()).toBe("off");
    expect(h.store.values.has(DEVICE_LOCK_KEY)).toBe(false);
  });

  it("empties the flag when the delete fails, so it reads as off", async () => {
    const h = harness({ flag: "on" });
    jest.mocked(h.store.deleteItemAsync).mockRejectedValueOnce(new Error("busy"));
    await h.lock.clear();
    // An emptied flag reads as off on the next start ("only the exact value on counts").
    expect(h.store.values.get(DEVICE_LOCK_KEY)).toBe("");
    expect(h.lock.getPhase()).toBe("off");
  });

  it("tells subscribers about each change", async () => {
    const h = harness({ flag: "on" });
    const seen: Array<string> = [];
    h.lock.subscribe((phase) => seen.push(phase));
    await h.lock.start();
    await h.lock.unlock();
    await h.lock.clear();
    expect(seen).toEqual(["locked", "unlocked", "off"]);
  });
});

/** A promise whose answer the test gives when it chooses. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("clear during a cold start", () => {
  it("a flag read still pending when clear runs never locks afterwards", async () => {
    const h = harness({ flag: "on" });
    const read = deferred<string | null>();
    jest.mocked(h.store.getItemAsync).mockReturnValueOnce(read.promise);
    const starting = h.lock.start();
    await h.lock.clear();
    read.resolve("on");
    await starting;
    expect(h.lock.getPhase()).toBe("off");
    expect(h.screenCapture.prevent).not.toHaveBeenCalled();
    expect(h.auth.getEnrolledLevelAsync).not.toHaveBeenCalled();
  });

  it("a screen lock check still pending when clear runs never locks afterwards", async () => {
    const h = harness({ flag: "on" });
    const level = deferred<number>();
    jest.mocked(h.auth.getEnrolledLevelAsync).mockReturnValueOnce(level.promise);
    const starting = h.lock.start();
    // Let the flag read answer, so start is waiting on the screen lock check.
    await Promise.resolve();
    await Promise.resolve();
    expect(h.auth.getEnrolledLevelAsync).toHaveBeenCalledTimes(1);
    await h.lock.clear();
    level.resolve(BIOMETRIC_STRONG);
    await starting;
    expect(h.lock.getPhase()).toBe("off");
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
  it("a cold start with the flag on blocks them before the phase leaves checking", async () => {
    const h = harness({ flag: "on" });
    const seenWhenLocked: Array<number> = [];
    h.lock.subscribe(() => seenWhenLocked.push(h.screenCapture.prevent.mock.calls.length));
    expect(calls(h)).toEqual([]);
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
    expect(calls(h)).toEqual(["prevent"]);
    // Set before anyone hears of the new phase, so before the shell can show.
    expect(seenWhenLocked).toEqual([1]);
  });

  it.each([
    ["the flag cannot be read", { flag: "on" }, true],
    ["the phone has no screen lock left", { flag: "on", level: NONE }, false],
  ])("a cold start where %s blocks them too", async (_name, over, unreadable) => {
    const h = harness(over);
    if (unreadable) {
      jest.mocked(h.store.getItemAsync).mockRejectedValueOnce(new Error("busy"));
    }
    await h.lock.start();
    expect(calls(h)).toEqual(["prevent"]);
  });

  it("a cold start with the flag off touches nothing", async () => {
    const h = harness();
    await h.lock.start();
    expect(calls(h)).toEqual([]);
  });

  it("turning on blocks them once; locking and unlocking again never allows", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.turnOn();
    expect(calls(h)).toEqual(["prevent"]);
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
    // The return to the foreground applies the block again (S18 security review), never allows.
    expect(calls(h)).toEqual(["prevent", "prevent"]);
  });

  it("a cancelled turn-on blocks nothing", async () => {
    const h = harness({ succeed: false });
    await h.lock.start();
    expect(await h.lock.turnOn()).toBe("cancelled");
    expect(calls(h)).toEqual([]);
  });

  it("turning off allows them again; a cancelled turn-off does not", async () => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    await h.lock.unlock();
    h.setSucceed(false);
    await h.lock.turnOff();
    expect(calls(h)).toEqual(["prevent"]);
    h.setSucceed(true);
    await h.lock.turnOff();
    expect(calls(h)).toEqual(["prevent", "allow"]);
  });

  it.each([
    ["unlocked", true],
    ["locked", false],
  ])("clear (sign-out, session end, deletion) allows them again from %s", async (_p, unlock) => {
    const h = harness({ flag: "on" });
    await h.lock.start();
    if (unlock) {
      await h.lock.unlock();
    }
    await h.lock.clear();
    expect(calls(h)).toEqual(["prevent", "allow"]);
  });

  it("a native call that fails changes nothing about the lock", async () => {
    const h = harness();
    h.screenCapture.prevent.mockRejectedValueOnce(new Error("no window"));
    h.screenCapture.allow.mockRejectedValueOnce(new Error("no window"));
    await h.lock.start();
    expect(await h.lock.turnOn()).toBe("on");
    await h.lock.clear();
    expect(h.lock.getPhase()).toBe("off");
  });

  it("a refused block is tried again on the next return to the foreground while the lock is on", async () => {
    const h = harness({ flag: "on" });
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

  it("a refused block is not tried again once the lock is off", async () => {
    const h = harness({ flag: "on" });
    h.screenCapture.prevent.mockRejectedValueOnce(new Error("no window"));
    await h.lock.start();
    await h.lock.clear();
    h.lock.appStateChanged("active");
    expect(h.screenCapture.prevent).toHaveBeenCalledTimes(1);
    expect(h.screenCapture.allow).not.toHaveBeenCalled();
  });

  it("without the module (iOS, or an older build), the lock works the same", async () => {
    const store = memoryStore({ [DEVICE_LOCK_KEY]: "on" });
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => 3,
        authenticateAsync: async () => ({ success: true }),
      },
      store,
      accessible: 7,
      now: () => 0,
      isExempt: () => false,
      prompts: { unlock: "u", turnOn: "on", turnOff: "off" },
    });
    await lock.start();
    await lock.unlock();
    await lock.clear();
    expect(lock.getPhase()).toBe("off");
  });
});

describe("shared screenCaptureGuard integration", () => {
  it("holds appLock on cold start or turnOn and keeps capture blocked while another reason holds", async () => {
    const prevent = jest.fn(async () => {});
    const allow = jest.fn(async () => {});
    const guard = createScreenCaptureGuard({ prevent, allow });
    const store = memoryStore({ [DEVICE_LOCK_KEY]: "on" });
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => BIOMETRIC_STRONG,
        authenticateAsync: async () => ({ success: true }),
      },
      store,
      screenCapture: guard,
      accessible: 7,
      now: () => 0,
      isExempt: () => false,
      prompts: { unlock: "u", turnOn: "on", turnOff: "off" },
    });

    await lock.start();
    expect(guard.held()).toEqual(new Set(["appLock"]));
    expect(prevent).toHaveBeenCalledTimes(1);

    await lock.unlock();
    guard.hold("oneTimeToken");
    expect(await lock.turnOff()).toBe("off");
    expect(guard.held()).toEqual(new Set(["oneTimeToken"]));
    expect(allow).not.toHaveBeenCalled();

    guard.release("oneTimeToken");
    expect(guard.held()).toEqual(new Set());
    expect(allow).toHaveBeenCalledTimes(1);
  });

  it("clear releases appLock from the shared guard without dropping other held reasons", async () => {
    const prevent = jest.fn(async () => {});
    const allow = jest.fn(async () => {});
    const guard = createScreenCaptureGuard({ prevent, allow });
    const store = memoryStore();
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => BIOMETRIC_STRONG,
        authenticateAsync: async () => ({ success: true }),
      },
      store,
      screenCapture: guard,
      accessible: 7,
      now: () => 0,
      isExempt: () => false,
      prompts: { unlock: "u", turnOn: "on", turnOff: "off" },
    });

    await lock.start();
    expect(guard.held()).toEqual(new Set());
    guard.hold("hideAmounts");
    expect(await lock.turnOn()).toBe("on");
    expect(guard.held()).toEqual(new Set(["hideAmounts", "appLock"]));
    expect(prevent).toHaveBeenCalledTimes(1);

    await lock.clear();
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
      store: memoryStore({ [DEVICE_LOCK_KEY]: "on" }),
      screenCapture: guard,
      accessible: 7,
      now: () => 0,
      isExempt: () => false,
      prompts: { unlock: "u", turnOn: "on", turnOff: "off" },
    });

    await lock.start();
    lock.appStateChanged("background");
    lock.appStateChanged("active");
    expect(forwarded).not.toHaveBeenCalled();
  });
});
