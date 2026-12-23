import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useScrollEdges } from "./useScrollEdges";

/** jsdom has no layout: the box's sizes are set by hand, as the browser would report them. */
const size = (el: HTMLElement, sizes: { scrollHeight: number; clientHeight: number }) => {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: sizes.scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: sizes.clientHeight });
};

const Probe = () => {
  const ref = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(ref);
  return (
    <div
      ref={ref}
      data-above={edges.moreAbove}
      data-below={edges.moreBelow}
      data-overflows={edges.overflows}
      id="box"
    >
      <p>content</p>
    </div>
  );
};

const scrollTo = (el: HTMLElement, top: number) => {
  el.scrollTop = top;
  fireEvent.scroll(el);
};

describe("useScrollEdges", () => {
  it("reports no overflow while the content fits", () => {
    render(<Probe />);
    const box = screen.getByTestId("box");
    act(() => {
      size(box, { scrollHeight: 400, clientHeight: 400 });
      fireEvent.scroll(box);
    });
    expect(box.dataset).toMatchObject({ overflows: "false", above: "false", below: "false" });
  });

  it("follows the hidden edges as the box scrolls", () => {
    render(<Probe />);
    const box = screen.getByTestId("box");
    // 600 of content in a 400 box: 200 to scroll.
    act(() => {
      size(box, { scrollHeight: 600, clientHeight: 400 });
      scrollTo(box, 0);
    });
    expect(box.dataset).toMatchObject({ overflows: "true", above: "false", below: "true" });
    act(() => scrollTo(box, 100));
    expect(box.dataset).toMatchObject({ above: "true", below: "true" });
    // At 200 the bottom is reached: 200 + 400 = 600.
    act(() => scrollTo(box, 200));
    expect(box.dataset).toMatchObject({ above: "true", below: "false" });
  });

  it("treats a one pixel overhang as fitting (zoom rounding)", () => {
    render(<Probe />);
    const box = screen.getByTestId("box");
    act(() => {
      size(box, { scrollHeight: 401, clientHeight: 400 });
      scrollTo(box, 0);
    });
    expect(box.dataset.overflows).toBe("false");
  });
});

/** A box outside React with 600 of content in a 400 view, counting how often it is measured. */
const boxOf = (scrollHeight = 600) => {
  const el = document.createElement("div");
  const sizes = { scrollHeight, measured: 0 };
  Object.defineProperty(el, "scrollHeight", {
    get: () => {
      sizes.measured += 1;
      return sizes.scrollHeight;
    },
  });
  Object.defineProperty(el, "clientHeight", { value: 400 });
  return { el, sizes };
};

const FITS = { overflows: false, moreAbove: false, moreBelow: false };
const AT_TOP = { overflows: true, moreAbove: false, moreBelow: true };

/** Tells its callback only about elements it was asked to watch, as the browser's does. */
class FakeResizeObserver {
  static all: Array<FakeResizeObserver> = [];
  private readonly watched = new Set<Element>();
  private readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
    FakeResizeObserver.all.push(this);
  }
  observe(el: Element) {
    this.watched.add(el);
  }
  disconnect() {
    this.watched.clear();
  }
  static resized(el: Element) {
    for (const observer of FakeResizeObserver.all) {
      if (observer.watched.has(el)) {
        observer.callback();
      }
    }
  }
}

describe("useScrollEdges on the edge of each comparison", () => {
  // 600 of content in a 400 view scrolls by 200; within a pixel of either end counts as there.
  it.each([
    [1, { overflows: true, moreAbove: false, moreBelow: true }],
    [2, { overflows: true, moreAbove: true, moreBelow: true }],
    [198, { overflows: true, moreAbove: true, moreBelow: true }],
    [199, { overflows: true, moreAbove: true, moreBelow: false }],
  ])("scrolled by %i", (top, expected) => {
    const { el } = boxOf();
    el.scrollTop = top;
    const ref = { current: el };
    const { result } = renderHook(() => useScrollEdges(ref));
    expect(result.current).toEqual(expected);
  });

  it("notices an overflow that hides nothing at either edge", () => {
    // 402 in 400, scrolled by 1: one pixel above and one below, both within the slack.
    const { el, sizes } = boxOf(400);
    el.scrollTop = 1;
    const ref = { current: el };
    const { result } = renderHook(() => useScrollEdges(ref));
    expect(result.current).toEqual(FITS);
    sizes.scrollHeight = 402;
    act(() => {
      fireEvent.scroll(el);
    });
    expect(result.current).toEqual({ overflows: true, moreAbove: false, moreBelow: false });
  });

  it("hides nothing once the content fits, even with the old scroll position still set", () => {
    const { el } = boxOf(400);
    el.scrollTop = 100;
    const ref = { current: el };
    const { result } = renderHook(() => useScrollEdges(ref));
    expect(result.current).toEqual(FITS);
  });
});

/** Lets the mutation observer, which reports after the change, have its say. */
const mutate = (change: () => void) =>
  act(async () => {
    change();
    await Promise.resolve();
  });

describe("useScrollEdges following the box", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeResizeObserver.all = [];
  });

  it("reports nothing while there is no box", () => {
    const ref = { current: null };
    const { result } = renderHook(() => useScrollEdges(ref));
    expect(result.current).toEqual(FITS);
  });

  it("renders again only when an edge changes", () => {
    const { el } = boxOf();
    const ref = { current: el };
    const seen: Array<unknown> = [];
    renderHook(() => seen.push(useScrollEdges(ref)));
    act(() => scrollTo(el, 100));
    const before = seen.length;
    // React may render once more to find nothing changed, so go twice.
    act(() => scrollTo(el, 110));
    act(() => scrollTo(el, 120));
    act(() => scrollTo(el, 130));
    expect(seen.length - before).toBeLessThanOrEqual(1);
    expect(seen.at(-1)).toBe(seen[before - 1]);
  });

  it("measures the new box when it is given another ref", () => {
    const first = { current: boxOf(400).el };
    const second = { current: boxOf().el };
    const { result, rerender } = renderHook(({ ref }) => useScrollEdges(ref), {
      initialProps: { ref: first },
    });
    expect(result.current).toEqual(FITS);
    rerender({ ref: second });
    expect(result.current).toEqual(AT_TOP);
  });

  it("follows the box and its content as they resize", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const { el, sizes } = boxOf(400);
    const row = document.createElement("p");
    el.append(row);
    const ref = { current: el };
    const { result } = renderHook(() => useScrollEdges(ref));
    expect(result.current).toEqual(FITS);
    sizes.scrollHeight = 600;
    act(() => FakeResizeObserver.resized(row));
    expect(result.current).toEqual(AT_TOP);
    sizes.scrollHeight = 400;
    act(() => FakeResizeObserver.resized(el));
    expect(result.current).toEqual(FITS);
  });

  it("follows rows as they come, at any depth, and the size of each new one", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const { el, sizes } = boxOf(400);
    const ref = { current: el };
    const { result } = renderHook(() => useScrollEdges(ref));
    const row = document.createElement("ul");
    await mutate(() => {
      sizes.scrollHeight = 600;
      el.append(row);
    });
    expect(result.current).toEqual(AT_TOP);
    sizes.scrollHeight = 400;
    act(() => FakeResizeObserver.resized(row));
    expect(result.current).toEqual(FITS);
    await mutate(() => {
      sizes.scrollHeight = 600;
      row.append(document.createElement("li"));
    });
    expect(result.current).toEqual(AT_TOP);
  });

  it.each(["ResizeObserver", "MutationObserver"])(
    "still follows scrolling, and stops cleanly, in a browser with no %s",
    (missing) => {
      vi.stubGlobal("ResizeObserver", FakeResizeObserver);
      vi.stubGlobal(missing, undefined);
      const { el, sizes } = boxOf();
      const ref = { current: el };
      const { result, unmount } = renderHook(() => useScrollEdges(ref));
      expect(result.current).toEqual(AT_TOP);
      act(() => scrollTo(el, 200));
      expect(result.current).toEqual({ overflows: true, moreAbove: true, moreBelow: false });
      unmount();
      const { measured } = sizes;
      scrollTo(el, 0);
      expect(sizes.measured).toBe(measured);
    },
  );

  it("stops measuring once it is gone", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const { el, sizes } = boxOf();
    const ref = { current: el };
    const { unmount } = renderHook(() => useScrollEdges(ref));
    unmount();
    const { measured } = sizes;
    scrollTo(el, 100);
    expect(sizes.measured, "after a scroll").toBe(measured);
    FakeResizeObserver.resized(el);
    expect(sizes.measured, "after a resize").toBe(measured);
    await mutate(() => el.append(document.createElement("p")));
    expect(sizes.measured, "after a new row").toBe(measured);
  });
});
