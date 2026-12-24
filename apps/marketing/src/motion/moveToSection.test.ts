import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { moveToSection, STOP_HOLD_MS } from "./moveToSection";

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** A section whose top is always `top` from the top of the page. */
function section(top: number): HTMLElement {
  const element = document.createElement("section");
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, top, 0, 0));
  document.body.append(element);
  return element;
}

describe("moveToSection", () => {
  it("ends the last move's hold, whoever started it, so the page is never pulled both ways", () => {
    vi.useFakeTimers();
    const scrollTo = vi.fn<(to: ScrollToOptions) => void>();
    vi.stubGlobal("scrollTo", scrollTo);
    const released = vi.fn();
    // The hero's call to action, then the section control before the first hold is over.
    moveToSection(section(1000), { reduced: false, onRelease: released });
    expect(released).not.toHaveBeenCalled();
    moveToSection(section(3000), { reduced: false });
    expect(released).toHaveBeenCalledTimes(1);
    scrollTo.mockClear();
    vi.advanceTimersByTime(STOP_HOLD_MS);
    expect(scrollTo).toHaveBeenCalled();
    expect(new Set(scrollTo.mock.calls.map(([to]) => to.top))).toEqual(new Set([3000]));
  });
});
