/**
 * @jest-environment node
 */
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { NativeScreenCapture, ScreenCaptureReason } from "./screenCaptureGuard";

const noop = () => undefined;

function deferred<T = void>() {
  let resolve: (value: T | PromiseLike<T>) => void = noop;
  let reject: (reason?: unknown) => void = noop;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function flushMicrotasks() {
  return new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

/** A hand-driven clock for the guard's injected timers. */
function fakeTimers() {
  let clock = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; run: () => void }>();
  const schedule = (run: () => void, ms: number) => {
    const id = nextId++;
    pending.set(id, { at: clock + ms, run });
    return () => {
      pending.delete(id);
    };
  };
  /** Moves the clock on, running each timer that falls due in order. */
  async function advance(ms: number) {
    const until = clock + ms;
    for (;;) {
      const due = [...pending.entries()]
        .filter(([, t]) => t.at <= until)
        .sort(([, a], [, b]) => a.at - b.at)[0];
      if (!due) {
        break;
      }
      pending.delete(due[0]);
      clock = due[1].at;
      due[1].run();
      await flushMicrotasks();
    }
    clock = until;
  }
  return { schedule, advance, pendingCount: () => pending.size };
}

function fakeCapture() {
  const prevent = jest.fn(async () => {});
  const allow = jest.fn(async () => {});
  const capture: NativeScreenCapture = { prevent, allow };
  const calls = () =>
    [
      ...prevent.mock.invocationCallOrder.map((order) => [order, "prevent"] as const),
      ...allow.mock.invocationCallOrder.map((order) => [order, "allow"] as const),
    ]
      .sort(([a], [b]) => a - b)
      .map(([, name]) => name);
  return { capture, prevent, allow, calls };
}

describe("createScreenCaptureGuard", () => {
  it("calls prevent when the first reason is held and allow when the last is released", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    expect(guard.held()).toEqual(new Set());
    guard.hold("appLock");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["appLock"]));
    expect(h.calls()).toEqual(["prevent"]);

    await flushMicrotasks();
    guard.release("appLock");
    expect(guard.held()).toEqual(new Set());
    expect(h.calls()).toEqual(["prevent", "allow"]);
  });

  it("does not call prevent again for a second reason and waits until the last is released", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.hold("hideAmounts");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["appLock", "hideAmounts"]));
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("appLock");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["hideAmounts"]));
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("hideAmounts");
    expect(guard.held()).toEqual(new Set());
    expect(h.calls()).toEqual(["prevent", "allow"]);
  });

  it("is idempotent per reason: holding the same reason twice is one hold", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("oneTimeToken");
    await flushMicrotasks();
    guard.hold("oneTimeToken");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["oneTimeToken"]));
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("oneTimeToken");
    expect(guard.held()).toEqual(new Set());
    expect(h.calls()).toEqual(["prevent", "allow"]);
  });

  it("treats releasing a reason that is not held as a no-op and never calls allow", () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.release("appLock");
    guard.release("hideAmounts");
    expect(guard.held()).toEqual(new Set());
    expect(h.calls()).toEqual([]);
  });

  it("never overlaps native calls: repeat holds add none, and each return to the front re-applies prevent", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.hold("appLock");
    guard.hold("hideAmounts");
    expect(h.calls()).toEqual(["prevent"]);
    // Back in front, prevent is applied again (S18 security review); a second return while that
    // is in flight applies it once more when it settles, never two at once.
    guard.appStateChanged("active");
    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent", "prevent"]);
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent", "prevent"]);
    await flushMicrotasks();
    guard.release("hideAmounts");
    expect(h.calls()).toEqual(["prevent", "prevent", "prevent"]);

    guard.release("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent", "prevent", "prevent", "allow"]);
  });

  it("waits to call allow until an in-flight prevent resolves when released in flight", async () => {
    const h = fakeCapture();
    const pendingPrevent = deferred();
    h.prevent.mockReturnValueOnce(pendingPrevent.promise);
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("appLock");
    expect(guard.held()).toEqual(new Set());
    expect(h.calls()).toEqual(["prevent"]);

    pendingPrevent.resolve();
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "allow"]);
  });

  it("waits to call prevent until an in-flight allow resolves when held in flight", async () => {
    const h = fakeCapture();
    const pendingAllow = deferred();
    h.allow.mockReturnValueOnce(pendingAllow.promise);
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "allow"]);

    guard.hold("oneTimeToken");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["oneTimeToken"]));
    expect(h.calls()).toEqual(["prevent", "allow"]);

    pendingAllow.resolve();
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "allow", "prevent"]);
  });

  it("does not call allow or retry if prevent rejects after its hold was released in flight", async () => {
    const h = fakeCapture();
    const pendingPrevent = deferred();
    h.prevent.mockReturnValueOnce(pendingPrevent.promise);
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    guard.release("appLock");
    pendingPrevent.reject(new Error("no window"));
    await flushMicrotasks();

    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent"]);
  });

  it("retries a refused prevent on the next return to active while any reason still holds", async () => {
    const h = fakeCapture();
    h.prevent.mockRejectedValueOnce(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    expect(h.prevent).toHaveBeenCalledTimes(1);

    guard.appStateChanged("background");
    guard.appStateChanged("inactive");
    expect(h.prevent).toHaveBeenCalledTimes(1);

    guard.appStateChanged("active");
    expect(h.prevent).toHaveBeenCalledTimes(2);
    // In flight: a second return to active waits for it.
    guard.appStateChanged("active");
    expect(h.prevent).toHaveBeenCalledTimes(2);
    await flushMicrotasks();
  });

  it("does not retry a refused prevent on active once all reasons are released", async () => {
    const h = fakeCapture();
    h.prevent.mockRejectedValueOnce(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("hideAmounts");
    await flushMicrotasks();
    guard.release("hideAmounts");
    guard.appStateChanged("active");

    expect(h.prevent).toHaveBeenCalledTimes(1);
    expect(h.allow).not.toHaveBeenCalled();
  });

  it("lets a refused allow go and allows prevent again on a later hold", async () => {
    const h = fakeCapture();
    h.allow.mockRejectedValueOnce(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    await flushMicrotasks();

    guard.appStateChanged("active");
    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "allow"]);

    guard.hold("oneTimeToken");
    expect(h.calls()).toEqual(["prevent", "allow", "prevent"]);
  });

  it("still calls prevent once a refused in-flight allow settles if a hold arrived in flight", async () => {
    const h = fakeCapture();
    const pendingAllow = deferred();
    h.allow.mockReturnValueOnce(pendingAllow.promise);
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    guard.hold("hideAmounts");

    pendingAllow.reject(new Error("no window"));
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "allow", "prevent"]);
  });

  it("with no capture (iOS or missing module), only counts reasons without throwing", () => {
    const guard = createScreenCaptureGuard();

    guard.hold("appLock");
    guard.hold("hideAmounts");
    guard.hold("hideAmounts");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["appLock", "hideAmounts"]));

    guard.appStateChanged("active");
    guard.release("appLock");
    expect(guard.held()).toEqual(new Set<ScreenCaptureReason>(["hideAmounts"]));

    guard.release("hideAmounts");
    guard.release("oneTimeToken");
    expect(guard.held()).toEqual(new Set());
  });

  it("coordinates all three reasons together: prevent on first, allow on last", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.hold("hideAmounts");
    guard.hold("oneTimeToken");
    expect(guard.held()).toEqual(
      new Set<ScreenCaptureReason>(["appLock", "hideAmounts", "oneTimeToken"]),
    );
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("appLock");
    guard.release("oneTimeToken");
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("hideAmounts");
    expect(h.calls()).toEqual(["prevent", "allow"]);
  });
});

describe("createScreenCaptureGuard timers", () => {
  it("retries a refused prevent on a backoff of 1, 2 and 4 seconds until it is blocked", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    h.prevent
      .mockRejectedValueOnce(new Error("no window"))
      .mockRejectedValueOnce(new Error("no window"))
      .mockRejectedValueOnce(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await flushMicrotasks();
    expect(h.prevent).toHaveBeenCalledTimes(1);

    await t.advance(999);
    expect(h.prevent).toHaveBeenCalledTimes(1);
    await t.advance(1);
    expect(h.prevent).toHaveBeenCalledTimes(2);

    await t.advance(1999);
    expect(h.prevent).toHaveBeenCalledTimes(2);
    await t.advance(1);
    expect(h.prevent).toHaveBeenCalledTimes(3);

    await t.advance(3999);
    expect(h.prevent).toHaveBeenCalledTimes(3);
    await t.advance(1);
    expect(h.prevent).toHaveBeenCalledTimes(4);

    // Blocked now: no timer left and no more calls.
    expect(t.pendingCount()).toBe(0);
    await t.advance(60_000);
    expect(h.calls()).toEqual(["prevent", "prevent", "prevent", "prevent"]);
  });

  it("caps the retry backoff at 30 seconds", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    h.prevent.mockRejectedValue(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("hideAmounts");
    await flushMicrotasks();
    // 1 + 2 + 4 + 8 + 16 seconds, then 30 seconds each.
    await t.advance(31_000);
    expect(h.prevent).toHaveBeenCalledTimes(6);
    await t.advance(29_999);
    expect(h.prevent).toHaveBeenCalledTimes(6);
    await t.advance(1);
    expect(h.prevent).toHaveBeenCalledTimes(7);
    await t.advance(30_000);
    expect(h.prevent).toHaveBeenCalledTimes(8);
  });

  it("stops retrying once every reason is released", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    h.prevent.mockRejectedValue(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("oneTimeToken");
    await flushMicrotasks();
    await t.advance(1000);
    expect(h.prevent).toHaveBeenCalledTimes(2);

    guard.release("oneTimeToken");
    expect(t.pendingCount()).toBe(0);
    await t.advance(60_000);
    expect(h.calls()).toEqual(["prevent", "prevent"]);
  });

  it("starts the backoff again at 1 second after a block succeeds", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    h.prevent
      .mockRejectedValueOnce(new Error("no window"))
      .mockRejectedValueOnce(new Error("no window"))
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await flushMicrotasks();
    await t.advance(3000);
    expect(h.prevent).toHaveBeenCalledTimes(3);

    guard.release("appLock");
    await flushMicrotasks();
    guard.hold("appLock");
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent", "prevent", "allow", "prevent"]);
    await t.advance(1000);
    expect(h.prevent).toHaveBeenCalledTimes(5);
  });

  it("clears a prevent that never settles after 10 seconds and tries again", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    h.prevent.mockReturnValueOnce(new Promise<void>(noop));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await t.advance(9999);
    expect(h.prevent).toHaveBeenCalledTimes(1);
    await t.advance(1);
    expect(h.prevent).toHaveBeenCalledTimes(2);

    // The second call settled: blocked, so release allows.
    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "prevent", "allow"]);
    await flushMicrotasks();
    expect(t.pendingCount()).toBe(0);
  });

  it("clears an allow that never settles after 10 seconds so a later hold blocks again", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    h.allow.mockReturnValueOnce(new Promise<void>(noop));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    guard.hold("hideAmounts");
    expect(h.calls()).toEqual(["prevent", "allow"]);

    await t.advance(10_000);
    expect(h.calls()).toEqual(["prevent", "allow", "prevent"]);
  });

  it("allows once a timed-out prevent settles late after its reasons were released", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    const pendingPrevent = deferred();
    h.prevent.mockReturnValueOnce(pendingPrevent.promise);
    h.prevent.mockRejectedValueOnce(new Error("no window"));
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await t.advance(10_000);
    await flushMicrotasks();
    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "prevent"]);

    pendingPrevent.resolve();
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent", "allow"]);
  });
  it("calls prevent again on each return to active while a reason holds: an Android activity rebuild drops FLAG_SECURE", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    expect(h.prevent).toHaveBeenCalledTimes(1);

    guard.appStateChanged("background");
    expect(h.prevent).toHaveBeenCalledTimes(1);
    guard.appStateChanged("active");
    expect(h.prevent).toHaveBeenCalledTimes(2);
    await flushMicrotasks();

    // Still blocked: a release allows once.
    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "prevent", "allow"]);
  });

  it("does not call prevent on active while a native call is in flight, nor with no reason held", async () => {
    const h = fakeCapture();
    const pendingPrevent = deferred();
    h.prevent.mockReturnValueOnce(pendingPrevent.promise);
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    guard.appStateChanged("active");
    expect(h.prevent).toHaveBeenCalledTimes(1);
    // Released before the in-flight prevent settles: no re-apply, just the allow.
    guard.release("appLock");
    pendingPrevent.resolve();
    await flushMicrotasks();
    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent", "allow"]);
  });

  it("re-applies once an in-flight prevent settles when the app came back to active meanwhile", async () => {
    const h = fakeCapture();
    const pendingPrevent = deferred();
    h.prevent.mockReturnValueOnce(pendingPrevent.promise);
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    guard.appStateChanged("active");
    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent"]);
    // The activity may have been rebuilt after the window got the flag: apply it once more.
    pendingPrevent.resolve();
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent"]);
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent"]);

    guard.release("appLock");
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent", "allow"]);
  });

  it("re-applies once an in-flight prevent is refused, at once, when the app came back to active meanwhile", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    const pendingPrevent = deferred();
    h.prevent.mockReturnValueOnce(pendingPrevent.promise);
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    guard.appStateChanged("active");
    pendingPrevent.reject(new Error("no window"));
    await flushMicrotasks();
    // The return to active is the retry: no wait for the backoff timer.
    expect(h.calls()).toEqual(["prevent", "prevent"]);
  });
  it("still allows on release when the re-apply on active was refused, as FLAG_SECURE may still be on", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await flushMicrotasks();
    h.prevent.mockRejectedValueOnce(new Error("no window"));
    guard.appStateChanged("active");
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "prevent"]);

    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "prevent", "allow"]);
    await flushMicrotasks();
    expect(t.pendingCount()).toBe(0);
  });
  it("re-blocks when an allow given up on settles late after a new hold was already blocked", async () => {
    const h = fakeCapture();
    const t = fakeTimers();
    const pendingAllow = deferred();
    h.allow.mockReturnValueOnce(pendingAllow.promise);
    const guard = createScreenCaptureGuard(h.capture, { schedule: t.schedule });

    guard.hold("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    expect(h.calls()).toEqual(["prevent", "allow"]);

    // The allow hangs past the timeout; held again, the second prevent works.
    await t.advance(10_000);
    guard.hold("hideAmounts");
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "allow", "prevent"]);

    // The first allow lands after all and clears FLAG_SECURE: prevent a third time.
    pendingAllow.resolve();
    await flushMicrotasks();
    expect(h.calls()).toEqual(["prevent", "allow", "prevent", "prevent"]);
  });
});
