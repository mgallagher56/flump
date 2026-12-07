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

  it("never calls prevent or allow twice in a row for the same state", async () => {
    const h = fakeCapture();
    const guard = createScreenCaptureGuard(h.capture);

    guard.hold("appLock");
    await flushMicrotasks();
    guard.appStateChanged("active");
    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent"]);

    guard.release("appLock");
    await flushMicrotasks();
    guard.release("appLock");
    guard.appStateChanged("active");
    expect(h.calls()).toEqual(["prevent", "allow"]);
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
    await flushMicrotasks();

    guard.appStateChanged("active");
    expect(h.prevent).toHaveBeenCalledTimes(2);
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
