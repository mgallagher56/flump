import { render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { useShownHeight } from "./useShownHeight";

let resized: () => void = () => undefined;

class FakeResizeObserver {
  constructor(onResize: () => void) {
    resized = onResize;
  }
  observe = () => resized();
  disconnect = () => undefined;
}

const Bar = () => <div id="bar" ref={useShownHeight("--example-bar-height")} />;
const height = () => document.documentElement.style.getPropertyValue("--example-bar-height");

afterEach(() => vi.unstubAllGlobals());

it("says how tall the element is, again when it grows, and stops once it is gone", () => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  const drawn = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(52);
  const { unmount } = render(<Bar />);
  expect(height()).toBe("52px");
  drawn.mockReturnValue(153);
  resized();
  expect(height()).toBe("153px");
  unmount();
  expect(height()).toBe("");
  drawn.mockRestore();
});

it("leaves the usual height where the browser cannot watch one", () => {
  vi.stubGlobal("ResizeObserver", undefined);
  render(<Bar />);
  expect(height()).toBe("");
});
