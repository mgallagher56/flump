import { act, render } from "@testing-library/react";
import { useRef } from "react";
import type { FC } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useMeasuredBands } from "./useMeasuredBands";

const TOPS: Record<string, number> = { hero: 0, near: 500, below: 2000, last: 4000 };

const Page: FC = () => {
  const ref = useRef<HTMLElement>(null);
  useMeasuredBands(ref);
  return (
    <main ref={ref}>
      {Object.keys(TOPS).map((id) => (
        <section id={id} key={id} />
      ))}
    </main>
  );
};

const settle = () => act(() => vi.advanceTimersByTimeAsync(5000));

/** Every value `content-visibility` is given, by band, in order. */
let opened: Array<string> = [];

describe("useMeasuredBands", () => {
  beforeEach(() => {
    opened = [];
    vi.useFakeTimers();
    vi.stubGlobal("CSS", { supports: () => true });
    vi.stubGlobal("innerHeight", 900);
    vi.stubGlobal("innerWidth", 1280);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, TOPS[this.id] ?? 0, 1280, 400);
    });
    const set = CSSStyleDeclaration.prototype.setProperty;
    vi.spyOn(CSSStyleDeclaration.prototype, "setProperty").mockImplementation(function (
      this: CSSStyleDeclaration,
      name,
      value,
      priority,
    ) {
      if (name === "content-visibility") {
        opened.push(String(value));
        // Measured under the containment it has while it skips.
        expect(this.getPropertyValue("contain")).toBe("layout style paint");
      }
      set.call(this, name, value, priority);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lays out only the bands below the screen, then lets them skip again and says so", async () => {
    const { container } = render(<Page />);
    const main = container.querySelector("main");
    expect(main?.dataset.bandsMeasured).toBeUndefined();
    await settle();
    expect(opened).toEqual(["visible", "visible"]);
    expect(main?.dataset.bandsMeasured).toBe("true");
    for (const band of Array.from(main?.children ?? [])) {
      expect(band.getAttribute("style") ?? "").toBe("");
    }
  });

  it("measures again for a new width, and not for a new height alone", async () => {
    render(<Page />);
    await settle();
    opened = [];
    vi.stubGlobal("innerHeight", 800);
    window.dispatchEvent(new Event("resize"));
    await settle();
    expect(opened).toEqual([]);
    vi.stubGlobal("innerWidth", 1100);
    window.dispatchEvent(new Event("resize"));
    await settle();
    expect(opened).toEqual(["visible", "visible"]);
  });

  it("measures again when a band goes live or still", async () => {
    const { container } = render(<Page />);
    await settle();
    opened = [];
    container.querySelector("#below")?.setAttribute("data-live", "on");
    await settle();
    expect(opened).toEqual(["visible", "visible"]);
  });

  it("keeps a band laid out until its height has held for a frame", async () => {
    // The first frames of a band that was skipping can be drawn with old styles.
    const heights = [622, 3317];
    const seen: Array<[number, string]> = [];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const open = this.style.getPropertyValue("content-visibility");
      const height = this.id === "below" && open ? (heights.shift() ?? 3317) : 400;
      if (this.id === "below" && open) {
        seen.push([height, open]);
      }
      return new DOMRect(0, TOPS[this.id] ?? 0, 1280, height);
    });
    render(<Page />);
    await settle();
    expect(seen).toEqual([
      [622, "visible"],
      [3317, "visible"],
      [3317, "visible"],
    ]);
  });

  it("moves on from a band whose height never holds", async () => {
    let height = 400;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      height += 1;
      return new DOMRect(0, TOPS[this.id] ?? 0, 1280, height);
    });
    const { container } = render(<Page />);
    await settle();
    expect(opened).toEqual(["visible", "visible"]);
    expect(container.querySelector("main")?.dataset.bandsMeasured).toBe("true");
  });

  it("leaves a browser without content-visibility alone", async () => {
    vi.stubGlobal("CSS", { supports: () => false });
    render(<Page />);
    await settle();
    expect(opened).toEqual([]);
  });

  it("stops when the page goes away", async () => {
    const { unmount } = render(<Page />);
    unmount();
    await settle();
    expect(opened).toEqual([]);
  });
});
