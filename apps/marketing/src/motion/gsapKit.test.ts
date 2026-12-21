import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

/** Holds the page for `ms` with no frame, then lets one or two through. */
function holdFrames(ms: number) {
  vi.setSystemTime(Date.now() + ms);
  vi.advanceTimersByTime(20);
}

describe("gsapKit", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("finishes a 1.6 s moment within four late frames, however late they come (MK2)", async () => {
    const { gsap } = await import("./gsapKit");
    const state = { shown: 0 };
    gsap.to(state, { shown: 1, duration: 1.6, ease: "none" });
    holdFrames(3000);
    // One late frame counts as 0.5 s: 0.5 / 1.6 = 0.31, and up to 20 ms of frames after it.
    expect(state.shown).toBeGreaterThan(0.3);
    expect(state.shown).toBeLessThan(0.35);
    holdFrames(3000);
    holdFrames(3000);
    holdFrames(3000);
    expect(state.shown).toBe(1);
  });

  it("still plays a moment that starts straight after a long hold", async () => {
    const { gsap } = await import("./gsapKit");
    // Another moment keeps the clock awake.
    gsap.to({ v: 0 }, { v: 1, duration: 60 });
    vi.advanceTimersByTime(100);
    vi.setSystemTime(Date.now() + 5000);
    const state = { shown: 0 };
    gsap.to(state, { shown: 1, duration: 1.6, ease: "none" });
    vi.advanceTimersByTime(20);
    expect(state.shown).toBeLessThan(0.4);
    vi.advanceTimersByTime(1600);
    expect(state.shown).toBe(1);
  });
});
