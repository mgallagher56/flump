import type { AppLockPhase } from "../auth/deviceLock";
import type { SessionState } from "../auth/sessionMachine";
import { createAppInFront } from "./appInFront";

function phone(
  state: string,
  phase: AppLockPhase = "unlocked",
  status: SessionState["status"] = "signedIn",
) {
  let sessionStatus = status;
  const onSession = new Set<() => void>();
  const session = {
    getState: () => ({ status: sessionStatus }),
    subscribe: (listener: () => void) => {
      onSession.add(listener);
      return () => void onSession.delete(listener);
    },
  };
  const onState = new Set<(state: string) => void>();
  const onLock = new Set<(phase: AppLockPhase) => void>();
  const appState = {
    currentState: state,
    addEventListener: (_type: "change", listener: (state: string) => void) => {
      onState.add(listener);
      return { remove: () => void onState.delete(listener) };
    },
  };
  let lockPhase = phase;
  const lock = {
    getPhase: () => lockPhase,
    subscribe: (listener: (phase: AppLockPhase) => void) => {
      onLock.add(listener);
      return () => void onLock.delete(listener);
    },
  };
  return {
    app: createAppInFront({ appState, session, lock }),
    listening: () => onState.size + onLock.size + onSession.size,
    go(next: string) {
      appState.currentState = next;
      for (const listener of onState) {
        listener(next);
      }
    },
    setSession(next: SessionState["status"]) {
      sessionStatus = next;
      for (const listener of onSession) {
        listener();
      }
    },
    setLock(next: AppLockPhase) {
      lockPhase = next;
      for (const listener of onLock) {
        listener(next);
      }
    },
  };
}

const settled = async (promise: Promise<void>) => {
  let isDone = false;
  void promise.then(() => {
    isDone = true;
  });
  await jest.advanceTimersByTimeAsync(1);
  return () => isDone;
};

describe("createAppInFront", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("does not wait while the app is on the screen", async () => {
    const { app, listening } = phone("active");
    expect((await settled(app.wait()))()).toBe(true);
    expect(listening()).toBe(0);
  });

  it("waits until the app is back, then stops listening", async () => {
    const { app, go, listening } = phone("background");
    const isDone = await settled(app.wait());
    expect(isDone()).toBe(false);
    go("active");
    await jest.advanceTimersByTimeAsync(1);
    expect(isDone()).toBe(true);
    expect(listening()).toBe(0);
  });

  it("waits for the unlock when coming back locks the app", async () => {
    const { app, go, setLock } = phone("background");
    const isDone = await settled(app.wait());
    go("active");
    setLock("locked");
    await jest.advanceTimersByTimeAsync(1);
    expect(isDone()).toBe(false);
    setLock("unlocked");
    await jest.advanceTimersByTimeAsync(1);
    expect(isDone()).toBe(true);
  });

  it.each(["checking", "setPin", "locked"] as const)(
    "does not wait on the terms page, where a lock that is %s is never shown",
    async (phase) => {
      const { app } = phone("active", phase, "termsRequired");
      expect((await settled(app.wait()))()).toBe(true);
    },
  );

  it("stops waiting for an unlock when the person signs out instead", async () => {
    const { app, setSession, listening } = phone("active", "locked");
    const isDone = await settled(app.wait());
    expect(isDone()).toBe(false);
    setSession("signedOut");
    await jest.advanceTimersByTimeAsync(1);
    expect(isDone()).toBe(true);
    expect(listening()).toBe(0);
  });

  it("says whether the app left the screen, not for a system sheet over it", () => {
    const { app, go, listening } = phone("active");
    const sheet = app.watch();
    go("inactive");
    go("active");
    expect(sheet()).toBe(false);
    const away = app.watch();
    go("background");
    go("active");
    expect(away()).toBe(true);
    expect(listening()).toBe(0);
  });
});
