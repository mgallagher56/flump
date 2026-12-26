import { fakeAppLock, TEST_PIN } from "../testing/fakeAppLock";
import type { FakeAppLockOptions } from "../testing/fakeAppLock";
import { LOCK_AFTER_MS } from "./deviceLock";
import { createScreenCaptureGuard } from "./screenCaptureGuard";

const OTHER_PIN = "804462";
const WRONG = "111222";

function harness({
  monotonic = false,
  ...over
}: FakeAppLockOptions & { monotonic?: boolean } = {}) {
  let clock = 1_000_000;
  // The phone's monotonic clock (FlumpDevice); null when a reading fails.
  let mono: number | null = 5000;
  const screenCapture = {
    prevent: jest.fn(async () => {}),
    allow: jest.fn(async () => {}),
  };
  const fake = fakeAppLock({
    screenCapture,
    now: () => clock,
    monotonicNow: monotonic ? () => mono : undefined,
    ...over,
  });
  return {
    ...fake,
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
  };
}

type Harness = ReturnType<typeof harness>;

/** Away for `ms` in the background, then back. */
function awayFor(h: Harness, ms: number) {
  h.lock.appStateChanged("background");
  h.advance(ms);
  h.lock.appStateChanged("active");
}

const settle = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

beforeEach(() => jest.useRealTimers());

describe("a restored session (a cold start)", () => {
  it("is covered until the PIN is read, then locked, always", async () => {
    const h = harness();
    expect(h.lock.getPhase()).toBe("checking");
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
    expect(h.lock.getDetails()).toEqual({
      triesLeft: 5,
      biometricKind: "faceId",
      biometricHardware: "faceId",
      biometricsOn: true,
      prompt: "none",
    });
    expect(h.biometrics.confirm).not.toHaveBeenCalled();
  });

  it("fails closed when the PIN cannot be read", async () => {
    const h = harness();
    await h.pin.read();
    h.store.getItemAsync.mockRejectedValueOnce(new Error("no answer"));
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("locked");
    expect(await h.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "right" });
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.lock.getDetails().biometricsOn).toBe(true);
  });

  it.each([
    [TEST_PIN, "locked", true],
    [null, "signInNeeded", false],
  ] as const)(
    "a PIN that could not be read (%s) is read again on return, on to %s",
    async (pin, phase, biometricsOn) => {
      const h = harness({ pin });
      await h.pin.read();
      h.store.getItemAsync.mockRejectedValueOnce(new Error("the phone is locked"));
      await h.lock.start();
      expect(h.lock.getDetails().biometricsOn).toBe(false);
      awayFor(h, 1);
      await settle();
      expect(h.lock.getPhase()).toBe(phase);
      expect(h.lock.getDetails().biometricsOn).toBe(biometricsOn);
    },
  );

  it("with no PIN on this phone, needs a new sign-in: neither a PIN nor a face opens it", async () => {
    const h = harness({ pin: null });
    await h.lock.start();
    expect(h.lock.getPhase()).toBe("signInNeeded");
    await h.lock.unlock();
    expect(await h.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "unavailable" });
    expect(await h.lock.choosePin(TEST_PIN)).toBe(false);
    expect(h.lock.getPhase()).toBe("signInNeeded");
    expect(h.biometrics.confirm).not.toHaveBeenCalled();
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
  it("chooses a PIN, is offered the phone's biometrics, then opens and locks like any other", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("setPin");
    expect(await h.lock.choosePin(TEST_PIN)).toBe(true);
    expect(h.lock.getPhase()).toBe("offerBiometrics");
    expect(h.biometrics.confirm).not.toHaveBeenCalled();
    expect(await h.lock.answerOffer(true)).toBe(true);
    expect(h.biometrics.confirm).toHaveBeenCalledTimes(1);
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.lock.getDetails().biometricsOn).toBe(true);
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("locked");
    expect(await h.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "right" });
  });

  it("on a phone with no biometrics, opens once the PIN is chosen", async () => {
    const h = harness({ pin: null, kind: null });
    await h.lock.signedInNow();
    await h.lock.choosePin(TEST_PIN);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("Not now opens it with biometrics off, and asks the phone nothing", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    await h.lock.choosePin(TEST_PIN);
    expect(await h.lock.answerOffer(false)).toBe(true);
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.biometrics.confirm).not.toHaveBeenCalled();
    awayFor(h, LOCK_AFTER_MS);
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
    expect(h.biometrics.confirm).not.toHaveBeenCalled();
  });

  it("a face the phone does not know leaves the offer up, with biometrics off", async () => {
    const h = harness({ pin: null });
    h.biometrics.confirm.mockResolvedValue(false);
    await h.lock.signedInNow();
    await h.lock.choosePin(TEST_PIN);
    expect(await h.lock.answerOffer(true)).toBe(false);
    expect(h.lock.getPhase()).toBe("offerBiometrics");
    expect(await h.pin.read()).toMatchObject({ biometrics: false });
  });

  it("a PIN that cannot be kept opens nothing", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    h.store.setItemAsync.mockRejectedValueOnce(new Error("full"));
    expect(await h.lock.choosePin(TEST_PIN)).toBe(false);
    expect(h.lock.getPhase()).toBe("setPin");
  });

  it("forgets a PIN somebody else left on the phone", async () => {
    const h = harness();
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("setPin");
    expect(await h.pin.read()).toBeNull();
  });

  it("left for a minute while choosing: a new sign-in, or the PIN once there is one", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    awayFor(h, LOCK_AFTER_MS);
    expect(h.lock.getPhase()).toBe("checking");
    await settle();
    expect(h.lock.getPhase()).toBe("signInNeeded");

    const h2 = harness({ pin: null });
    await h2.lock.signedInNow();
    await h2.lock.choosePin(TEST_PIN);
    awayFor(h2, LOCK_AFTER_MS);
    expect(await h2.lock.answerOffer(false)).toBe(false);
    await settle();
    expect(h2.lock.getPhase()).toBe("locked");
  });

  it("takes the place of whatever lock the last person left", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("setPin");
    expect(await h.pin.read()).toBeNull();
  });

  it("left while choosing, screenshots stay blocked until sign-out", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    awayFor(h, LOCK_AFTER_MS);
    await settle();
    expect(h.screenCapture.allow).not.toHaveBeenCalled();
    await h.lock.clear();
    await settle();
    expect(h.screenCapture.allow).toHaveBeenCalledTimes(1);
  });

  it("back within the minute, it carries on choosing", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    awayFor(h, LOCK_AFTER_MS - 1);
    expect(h.lock.getPhase()).toBe("setPin");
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
function away(h: Harness, wall: number, mono: number) {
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

describe("unlocking with Face ID or a fingerprint", () => {
  it("two presses ask once", async () => {
    const h = harness();
    await h.lock.start();
    await Promise.all([h.lock.unlock(), h.lock.unlock()]);
    expect(h.biometrics.confirm).toHaveBeenCalledTimes(1);
    expect(h.lock.getPhase()).toBe("unlocked");
  });

  it("an answer that arrives after a sign-out opens nothing", async () => {
    const h = harness();
    await h.lock.start();
    h.biometrics.confirm.mockImplementationOnce(async () => {
      void h.lock.clear();
      return true;
    });
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("checking");
  });

  it("a cancelled or failed prompt stays locked, and says the prompt is over", async () => {
    const h = harness();
    await h.lock.start();
    h.biometrics.confirm.mockResolvedValueOnce(false);
    const seen: Array<string> = [];
    h.lock.subscribe(() => seen.push(h.lock.getDetails().prompt));
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("locked");
    expect(seen).toEqual(["open", "closed"]);
  });

  it("asks nothing when it is off, or the phone's face and fingers have been removed", async () => {
    const off = harness({ biometricsOn: false });
    await off.lock.start();
    await off.lock.unlock();
    const removed = harness();
    await removed.lock.start();
    removed.biometrics.kind.mockResolvedValue(null);
    await removed.lock.unlock();
    for (const h of [off, removed]) {
      expect(h.biometrics.confirm).not.toHaveBeenCalled();
      expect(h.lock.getPhase()).toBe("locked");
    }
    expect(removed.lock.getDetails().biometricKind).toBeNull();
  });
});

describe("unlocking with the PIN", () => {
  it("the right one opens it; a wrong one stays locked with one try fewer", async () => {
    const h = harness();
    await h.lock.start();
    expect(await h.lock.unlockWithPin(WRONG)).toEqual({ result: "wrong", triesLeft: 4 });
    expect(h.lock.getPhase()).toBe("locked");
    expect(h.lock.getDetails().triesLeft).toBe(4);
    await h.lock.unlockWithPin(TEST_PIN);
    expect(h.lock.getPhase()).toBe("unlocked");
    expect(h.lock.getDetails().triesLeft).toBe(5);
  });

  it("after 5 wrong in a row the right one no longer opens it, even after a cold start", async () => {
    const h = harness();
    await h.lock.start();
    for (let i = 0; i < 5; i += 1) {
      await h.lock.unlockWithPin(WRONG);
    }
    expect(await h.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "tooMany" });
    expect(h.lock.getPhase()).toBe("locked");
    const cold = harness({ pin: null, store: h.store });
    await cold.lock.start();
    expect(cold.lock.getDetails().triesLeft).toBe(0);
    expect(await cold.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "tooMany" });
  });

  it("Face ID still opens it then, and gives the PIN its tries back", async () => {
    const h = harness();
    await h.lock.start();
    for (let i = 0; i < 5; i += 1) {
      await h.lock.unlockWithPin(WRONG);
    }
    await h.lock.unlock();
    expect(h.lock.getPhase()).toBe("unlocked");
    awayFor(h, LOCK_AFTER_MS);
    expect(await h.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "right" });
  });

  it("a right PIN whose answer comes after a sign-out opens nothing", async () => {
    const h = harness();
    await h.lock.start();
    const trying = h.lock.unlockWithPin(TEST_PIN);
    void h.lock.clear();
    expect(await trying).toEqual({ result: "unavailable" });
    expect(h.lock.getPhase()).toBe("checking");
  });
});

describe("Security: changing the PIN and turning biometrics on", () => {
  async function unlocked(over: FakeAppLockOptions = {}) {
    const h = harness(over);
    await h.lock.start();
    await h.lock.unlockWithPin(TEST_PIN);
    return h;
  }

  it("changes the PIN given the current one, and keeps the biometrics choice", async () => {
    const h = await unlocked();
    expect(await h.lock.checkPin(TEST_PIN)).toEqual({ result: "right" });
    expect(await h.lock.changePin(TEST_PIN, OTHER_PIN)).toBe(true);
    awayFor(h, LOCK_AFTER_MS);
    expect(await h.lock.unlockWithPin(TEST_PIN)).toMatchObject({ result: "wrong" });
    expect(await h.lock.unlockWithPin(OTHER_PIN)).toEqual({ result: "right" });
    expect(await h.pin.read()).toMatchObject({ biometrics: true });
  });

  it("a wrong current PIN changes nothing and counts as a try", async () => {
    const h = await unlocked();
    expect(await h.lock.changePin(WRONG, OTHER_PIN)).toBe(false);
    expect(h.lock.getDetails().triesLeft).toBe(4);
    expect(await h.lock.checkPin(TEST_PIN)).toEqual({ result: "right" });
  });

  it("turning biometrics on asks the phone once; a no leaves it off", async () => {
    const h = await unlocked({ biometricsOn: false });
    h.biometrics.confirm.mockResolvedValueOnce(false);
    expect(await h.lock.turnOnBiometrics()).toBe(false);
    expect(h.lock.getDetails().biometricsOn).toBe(false);
    expect(await h.lock.turnOnBiometrics()).toBe(true);
    expect(h.lock.getDetails().biometricsOn).toBe(true);
    expect(await h.pin.read()).toMatchObject({ biometrics: true });
  });
});

describe("a forgotten PIN", () => {
  it.each([
    ["locked", {}],
    ["signInNeeded", { pin: null }],
  ] as const)(
    "from %s, only a sign-in that went through goes on to a new one",
    async (from, over) => {
      const h = harness(over);
      await h.lock.start();
      await h.lock.replacePin(async () => false);
      expect(h.lock.getPhase()).toBe(from);
      await h.lock.replacePin(async () => true);
      expect(h.lock.getPhase()).toBe("setPin");
      await h.lock.choosePin(OTHER_PIN);
      await h.lock.answerOffer(false);
      awayFor(h, LOCK_AFTER_MS);
      expect(await h.lock.unlockWithPin(OTHER_PIN)).toEqual({ result: "right" });
    },
  );

  it("until the new one is chosen the old one stays, so leaving comes back to the lock", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.replacePin(async () => true);
    awayFor(h, LOCK_AFTER_MS);
    await settle();
    expect(h.lock.getPhase()).toBe("locked");
    expect(await h.lock.unlockWithPin(TEST_PIN)).toEqual({ result: "right" });
  });

  it("a sign-in that ends after a sign-out changes nothing", async () => {
    const h = harness();
    await h.lock.start();
    await h.lock.replacePin(async () => {
      await h.lock.clear();
      return true;
    });
    expect(h.lock.getPhase()).toBe("checking");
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
    void h.lock.clear();
    ended(false);
    expect(h.lock.getPhase()).toBe("checking");
  });

  it("time spent in the phone's own unlock prompt never locks", async () => {
    const h = harness();
    await h.lock.start();
    h.biometrics.confirm.mockImplementationOnce(async () => {
      awayFor(h, LOCK_AFTER_MS * 2);
      return true;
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
  it.each([
    ["with", TEST_PIN],
    ["without", null],
  ])("covers again at once and asks nothing, %s a PIN", async (_, pin) => {
    const h = harness({ pin });
    await h.lock.start();
    const clearing = h.lock.clear();
    expect(h.lock.getPhase()).toBe("checking");
    await clearing;
    expect(h.store.values.size).toBe(0);
    expect(h.biometrics.confirm).not.toHaveBeenCalled();
  });

  it("tells subscribers about each change, and the next person starts afresh", async () => {
    const h = harness();
    const seen: Array<string> = [];
    h.lock.subscribe((phase) => {
      if (seen.at(-1) !== phase) {
        seen.push(phase);
      }
    });
    await h.lock.start();
    await h.lock.unlock();
    void h.lock.clear();
    await h.lock.signedInNow();
    expect(seen).toEqual(["locked", "unlocked", "checking", "setPin"]);
    expect(h.lock.getDetails()).toMatchObject({ triesLeft: 5, biometricsOn: false });
  });

  it("a read of the PIN still pending when it runs changes nothing afterwards", async () => {
    const h = harness();
    const starting = h.lock.start();
    void h.lock.clear();
    await starting;
    expect(h.lock.getPhase()).toBe("checking");
    expect(h.screenCapture.prevent).not.toHaveBeenCalled();
  });

  it("a PIN being saved when it runs is forgotten too", async () => {
    const h = harness({ pin: null });
    await h.lock.signedInNow();
    const choosing = h.lock.choosePin(TEST_PIN);
    const clearing = h.lock.clear();
    expect(await choosing).toBe(false);
    await clearing;
    expect(h.lock.getPhase()).toBe("checking");
    expect(await h.pin.read()).toBeNull();
  });
});

/** Which native calls were made, in order. */
const calls = (h: Harness) =>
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

  it("a phone with no PIN yet blocks them too", async () => {
    const h = harness({ pin: null });
    await h.lock.start();
    expect(calls(h)).toEqual(["prevent"]);
  });

  it("a sign-in blocks them once; locking and unlocking again never allows", async () => {
    const h = harness();
    await h.lock.signedInNow();
    await h.lock.choosePin(TEST_PIN);
    await h.lock.answerOffer(true);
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
    void h.lock.clear();
    expect(calls(h)).toEqual(["prevent", "allow"]);
  });

  it("a native call that fails changes nothing about the lock", async () => {
    const h = harness();
    h.screenCapture.prevent.mockRejectedValueOnce(new Error("no window"));
    h.screenCapture.allow.mockRejectedValueOnce(new Error("no window"));
    await h.lock.signedInNow();
    expect(h.lock.getPhase()).toBe("setPin");
    void h.lock.clear();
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
    void h.lock.clear();
    h.lock.appStateChanged("active");
    expect(h.screenCapture.prevent).toHaveBeenCalledTimes(1);
    expect(h.screenCapture.allow).not.toHaveBeenCalled();
  });

  it("without the module (iOS, or an older build), the lock works the same", async () => {
    const { lock } = fakeAppLock();
    await lock.start();
    await lock.unlock();
    void lock.clear();
    expect(lock.getPhase()).toBe("checking");
  });
});

describe("shared screenCaptureGuard integration", () => {
  it("clear releases appLock from the shared guard without dropping other held reasons", async () => {
    const prevent = jest.fn(async () => {});
    const allow = jest.fn(async () => {});
    const guard = createScreenCaptureGuard({ prevent, allow });
    const { lock } = fakeAppLock({ screenCapture: guard });

    guard.hold("hideAmounts");
    await lock.start();
    expect(guard.held()).toEqual(new Set(["hideAmounts", "appLock"]));
    expect(prevent).toHaveBeenCalledTimes(1);

    void lock.clear();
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
    const { lock } = fakeAppLock({ screenCapture: guard });

    await lock.start();
    lock.appStateChanged("background");
    lock.appStateChanged("active");
    expect(forwarded).not.toHaveBeenCalled();
  });
});
