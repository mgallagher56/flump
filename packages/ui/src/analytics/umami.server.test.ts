// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import {
  isVisitCountingOff,
  setVisitCountingOff,
  subscribeVisitCounting,
  trackUmamiEvent,
  trackUmamiPageView,
} from "./umami";

describe("visit counting on the server", () => {
  it("has no window, so it reads as on, keeps nothing and sends nothing", () => {
    expect(typeof window).toBe("undefined");
    expect(isVisitCountingOff()).toBe(false);
    expect(() => setVisitCountingOff(true)).not.toThrow();
    const listener = vi.fn();
    expect(() => subscribeVisitCounting(listener)()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
    expect(() => trackUmamiEvent("waitlist")).not.toThrow();
    expect(() => trackUmamiPageView("https://flump.io/")).not.toThrow();
  });
});
