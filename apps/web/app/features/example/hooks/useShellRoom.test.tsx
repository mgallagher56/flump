import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { roomForBar, roomForSwitch, useShellRoom } from "./useShellRoom";
import type { ShellRoom } from "./useShellRoom";

let resized: () => void = () => undefined;
const stopped = vi.fn<() => void>();

class FakeResizeObserver {
  constructor(onResize: () => void) {
    resized = onResize;
  }
  observe = () => resized();
  disconnect = stopped;
}

const Shown = ({ room }: { room: ShellRoom }) => <div ref={useShellRoom<HTMLDivElement>(room)} />;
const Shell = ({ room }: { room?: ShellRoom }) => (
  <main data-app-shell="">
    <header>{room ? <Shown room={room} /> : null}</header>
  </main>
);
const style = (name: string) => screen.getByRole("main").style.getPropertyValue(name);

let height = 0;
beforeEach(() => {
  stopped.mockClear();
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  // The header is the bar and the 67px row under it.
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.tagName === "HEADER" ? height + 67 : height;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("starts what sticks below the header under the bar too, again when the bar grows", () => {
  height = 52;
  const { rerender } = render(<Shell room={roomForBar} />);
  expect(style("--app-header-offset")).toBe("119px");
  height = 153;
  resized();
  expect(stopped).not.toHaveBeenCalled();
  expect(style("--app-header-offset")).toBe("220px");
  rerender(<Shell />);
  expect(style("--app-header-offset")).toBe("");
  expect(stopped).toHaveBeenCalledOnce();
});

it("ends the page above the switch, in place of the plus's room, until the switch goes", () => {
  height = 48;
  const { rerender } = render(<Shell room={roomForSwitch} />);
  expect(style("padding-bottom")).toBe("60px");
  expect(style("--app-quick-actions-offset")).toBe("0px");
  rerender(<Shell />);
  expect(style("padding-bottom")).toBe("");
  expect(style("--app-quick-actions-offset")).toBe("");
});

it("changes nothing where the browser cannot watch a size", () => {
  vi.stubGlobal("ResizeObserver", undefined);
  render(<Shell room={roomForBar} />);
  expect(style("--app-header-offset")).toBe("");
});
