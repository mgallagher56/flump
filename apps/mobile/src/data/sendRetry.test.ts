/**
 * The timed sends while Flump does not answer (`sendRetry.ts`, review 12 December 2026): 30
 * seconds, then doubling up to 5 minutes; from 30 seconds again once nothing waits; no timer
 * while nothing waits or the app is in the background. The outbox is a stand-in whose run either
 * reaches Flump (every edit goes) or not (they stay).
 */
import type { OutboxState, QueuedEdit } from "./outbox";
import { RETRY_FIRST_MS, RETRY_MAX_MS, startSendRetry } from "./sendRetry";

const edit = (over: Partial<QueuedEdit> = {}): QueuedEdit => ({
  id: "e1",
  kind: "budget.update",
  queuedAt: 0,
  target: "row-1",
  body: { amount: 40 },
  ...over,
});

function fakeOutbox(edits: ReadonlyArray<QueuedEdit>) {
  let state: OutboxState = { edits, sending: false };
  const listeners = new Set<(next: OutboxState) => void>();
  const set = (next: OutboxState) => {
    state = next;
    for (const listener of listeners) {
      listener(state);
    }
  };
  const flumpAnswers = { now: false };
  const flush = jest.fn(async () => {
    if (flumpAnswers.now) {
      set({ edits: [], sending: false });
    }
  });
  return {
    outbox: {
      getState: () => state,
      subscribe(listener: (next: OutboxState) => void) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      flush,
    },
    flush,
    flumpAnswers,
    set,
  };
}

function fakeForeground() {
  const state = { active: true };
  const listeners = new Set<() => void>();
  return {
    foreground: {
      active: () => state.active,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
    move(active: boolean) {
      state.active = active;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

/** Moves the clock on by `ms` and lets the run it starts end. */
async function wait(ms: number) {
  await jest.advanceTimersByTimeAsync(ms);
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("startSendRetry", () => {
  it("tries at 30 s, then 60 s, then 120 s after, while Flump does not answer", async () => {
    const { outbox, flush } = fakeOutbox([edit()]);
    const stop = startSendRetry(outbox, fakeForeground().foreground);
    await wait(RETRY_FIRST_MS - 1);
    expect(flush).toHaveBeenCalledTimes(0);
    await wait(1);
    expect(flush).toHaveBeenCalledTimes(1);
    // 30 s doubled: 60 s.
    await wait(60_000 - 1);
    expect(flush).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(flush).toHaveBeenCalledTimes(2);
    // 60 s doubled: 120 s.
    await wait(120_000 - 1);
    expect(flush).toHaveBeenCalledTimes(2);
    await wait(1);
    expect(flush).toHaveBeenCalledTimes(3);
    stop();
  });

  it("never waits more than 5 minutes between tries", async () => {
    const { outbox, flush } = fakeOutbox([edit()]);
    const stop = startSendRetry(outbox, fakeForeground().foreground);
    // 30 + 60 + 120 + 240 s = 450 s: four tries; the next wait is 300 s (480 s doubled, capped).
    await wait(450_000);
    expect(flush).toHaveBeenCalledTimes(4);
    await wait(RETRY_MAX_MS - 1);
    expect(flush).toHaveBeenCalledTimes(4);
    await wait(1);
    expect(flush).toHaveBeenCalledTimes(5);
    await wait(RETRY_MAX_MS);
    expect(flush).toHaveBeenCalledTimes(6);
    stop();
  });

  it("once a try sends everything, no timer runs; a new save waits 30 s again", async () => {
    const { outbox, flush, flumpAnswers, set } = fakeOutbox([edit()]);
    const stop = startSendRetry(outbox, fakeForeground().foreground);
    await wait(RETRY_FIRST_MS);
    await wait(60_000);
    expect(flush).toHaveBeenCalledTimes(2);
    flumpAnswers.now = true;
    await wait(120_000);
    expect(flush).toHaveBeenCalledTimes(3);
    expect(jest.getTimerCount()).toBe(0);
    flumpAnswers.now = false;
    set({ edits: [edit({ id: "e2" })], sending: false });
    await wait(RETRY_FIRST_MS - 1);
    expect(flush).toHaveBeenCalledTimes(3);
    await wait(1);
    expect(flush).toHaveBeenCalledTimes(4);
    stop();
  });

  it("no timer while nothing waits, or only edits held for the person", () => {
    const held = edit({ check: { reason: "gone" } });
    const behind = edit({ id: "e2" });
    const stop = startSendRetry(fakeOutbox([held, behind]).outbox, fakeForeground().foreground);
    expect(jest.getTimerCount()).toBe(0);
    stop();
    const none = startSendRetry(fakeOutbox([]).outbox, fakeForeground().foreground);
    expect(jest.getTimerCount()).toBe(0);
    none();
  });

  it("pauses in the background and starts again in front", async () => {
    const { outbox, flush } = fakeOutbox([edit()]);
    const app = fakeForeground();
    const stop = startSendRetry(outbox, app.foreground);
    await wait(RETRY_FIRST_MS - 1000);
    app.move(false);
    expect(jest.getTimerCount()).toBe(0);
    await wait(10 * RETRY_MAX_MS);
    expect(flush).not.toHaveBeenCalled();
    app.move(true);
    await wait(RETRY_FIRST_MS);
    expect(flush).toHaveBeenCalledTimes(1);
    stop();
  });

  it("stopped (offline, or signed out), it never tries again", async () => {
    const { outbox, flush } = fakeOutbox([edit()]);
    const stop = startSendRetry(outbox, fakeForeground().foreground);
    stop();
    expect(jest.getTimerCount()).toBe(0);
    await wait(10 * RETRY_MAX_MS);
    expect(flush).not.toHaveBeenCalled();
  });
});
