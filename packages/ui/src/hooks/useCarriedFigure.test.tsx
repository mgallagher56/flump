import { act, render } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import type { FC, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeAnimations } from "../testing/fakeAnimations";
import { useCarriedFigure } from "./useCarriedFigure";

/** Where each figure is drawn: small on its card, twice the size at the head of its page. */
const PLACES: Record<string, DOMRect> = {
  card: new DOMRect(20, 300, 80, 20),
  page: new DOMRect(40, 100, 160, 40),
  below: new DOMRect(20, 5000, 80, 20),
};

const Figure: FC<{ place: string; name?: string; children?: ReactNode }> = ({
  place,
  name = "savings",
  children = "£17,600",
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  useCarriedFigure(ref, name, "flight");
  return (
    <span data-place={place} ref={ref}>
      {children}
    </span>
  );
};

/** Scroll restoration: a later layout effect than the figure's own puts the page at its top. */
const ScrollToTop: FC = () => {
  useLayoutEffect(() => {
    document.querySelector('[data-place="below"]')?.setAttribute("data-place", "page");
  }, []);
  return null;
};

let animations = fakeAnimations();

/** Shows the first page, then the second in its place. */
const move = async (first: ReactNode, second: ReactNode) => {
  const view = render(<div key="first">{first}</div>);
  await act(async () => view.rerender(<div key="second">{second}</div>));
  return view;
};
const flight = () => document.querySelector(".flight");

beforeEach(() => {
  animations = fakeAnimations();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return PLACES[this.getAttribute("data-place") ?? ""] ?? new DOMRect();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  animations.restore();
  document.documentElement.removeAttribute("data-motion");
});

describe("useCarriedFigure", () => {
  it("moves a copy from the card to the page, and shows the page's own figure when it lands", async () => {
    await move(<Figure place="card" />, <Figure place="page" />);
    const [trip, hidden] = animations.played;
    expect(trip?.element).toBe(flight());
    // The card's figure is 20px tall and the page's 40px, so the copy starts at half its size.
    expect(trip?.keyframes).toEqual([
      { transform: "translate(20px, 300px) scale(0.5)" },
      { transform: "translate(40px, 100px) scale(1)" },
    ]);
    expect(hidden?.element.getAttribute("data-place")).toBe("page");
    expect(hidden?.keyframes).toEqual([{ opacity: 0 }, { opacity: 0 }]);
    trip?.finish();
    expect(flight()).toBeNull();
  });

  it("draws the copy from an attribute, so the page holds the figure's words once", async () => {
    await move(
      <Figure place="card" />,
      <Figure place="page">
        <span aria-hidden="true">−£40</span>
        <span>minus £40</span>
      </Figure>,
    );
    expect(flight()?.getAttribute("data-carried")).toBe("−£40");
    expect(flight()?.textContent).toBe("");
    expect(flight()?.getAttribute("aria-hidden")).toBe("true");
  });

  it("stops when the page it was going to is left", async () => {
    const view = await move(<Figure place="card" />, <Figure place="page" />);
    expect(flight()).not.toBeNull();
    view.unmount();
    expect(flight()).toBeNull();
    expect(animations.played[1]?.cancelled).toBe(1);
  });

  it.each([
    ["a different figure", <Figure key="a" name="pension" place="card" />],
    ["a figure that is off the screen", <Figure key="b" place="below" />],
    ["a page without the figure", <p key="c">Your budget</p>],
  ])("does not move from %s", async (_, first) => {
    await move(first, <Figure place="page" />);
    expect(animations.played).toHaveLength(0);
    expect(flight()).toBeNull();
  });

  it("does not move to a place that is off the screen", async () => {
    await move(<Figure place="card" />, <Figure place="below" />);
    expect(animations.played).toHaveLength(0);
  });

  it("measures the new page once it has been put at its top", async () => {
    await move(
      <Figure place="card" />,
      <>
        <Figure place="below" />
        <ScrollToTop />
      </>,
    );
    expect(animations.played[0]?.keyframes[1]).toEqual({
      transform: "translate(40px, 100px) scale(1)",
    });
  });

  it("forgets a figure once its page has gone", async () => {
    const view = await move(<Figure place="card" />, <p>Your budget</p>);
    await act(async () => view.rerender(<Figure place="page" />));
    expect(animations.played).toHaveLength(0);
  });

  it("moves nothing with reduced motion", async () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    await move(<Figure place="card" />, <Figure place="page" />);
    expect(animations.played).toHaveLength(0);
  });
});
