import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  CHILDCARE_HAND_OVER_MS,
  clearChildcareHandOver,
  openBudgetWithChildcare,
  peekChildcareHandOver,
} from "./childcareHandOver";

describe("the childcare calculator's hand-over to Budget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearChildcareHandOver();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens Budget with no amount in the address, and is taken once", () => {
    const navigate = vi.fn();
    openBudgetWithChildcare(navigate, 401);
    expect(navigate.mock.calls).toEqual([["/app/budget?add=1"]]);
    expect(peekChildcareHandOver()).toBe(401);
    expect(peekChildcareHandOver()).toBe(401);
    clearChildcareHandOver();
    expect(peekChildcareHandOver()).toBeUndefined();
  });

  it("is dropped when Budget did not open in time", () => {
    openBudgetWithChildcare(vi.fn(), 401);
    vi.advanceTimersByTime(CHILDCARE_HAND_OVER_MS + 1);
    expect(peekChildcareHandOver()).toBeUndefined();
  });
});
