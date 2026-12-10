import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vite-plus/test";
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
