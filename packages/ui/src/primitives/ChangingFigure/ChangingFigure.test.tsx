import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeAnimations } from "../../testing/fakeAnimations";
import { ChangingFigure } from "./ChangingFigure";

let animations = fakeAnimations();
let now = 0;

const show = (figure: string) => {
  const view = render(<ChangingFigure>{figure}</ChangingFigure>);
  return {
    root: view.container.firstElementChild,
    change: (next: string, afterMs: number) => {
      now += afterMs;
      view.rerender(<ChangingFigure>{next}</ChangingFigure>);
    },
  };
};

const minus = (text: string) => (
  <ChangingFigure>
    <span aria-hidden="true">{`−£${text}`}</span>
    <span>{`minus £${text}`}</span>
  </ChangingFigure>
);

beforeEach(() => {
  animations = fakeAnimations();
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
  animations.restore();
  document.documentElement.removeAttribute("data-motion");
});

describe("ChangingFigure", () => {
  it("fades the old figure out as the new one fades in, and only ever holds the new one", () => {
    const { root, change } = show("£41,400");
    expect(animations.played).toHaveLength(0);
    change("£52,000", 2000);
    expect(root?.textContent).toBe("£52,000");
    expect(root?.getAttribute("data-was")).toBe("£41,400");
    expect(animations.played.map((a) => [a.options.pseudoElement, a.options.duration])).toEqual([
      ["::after", 120],
      [undefined, 120],
    ]);
    animations.played[0]?.finish();
    expect(root?.hasAttribute("data-was")).toBe(false);
  });

  it("follows a dragged slider at once: the second step ends the first one's fade", () => {
    const { root, change } = show("£41,400");
    change("£41,500", 2000);
    for (let step = 1; step <= 30; step += 1) {
      change(`£${41_500 + step}`, 30);
    }
    // The first step only, and cut short.
    expect(animations.played.map((a) => a.cancelled)).toEqual([1, 1]);
    expect(root?.hasAttribute("data-was")).toBe(false);
  });

  it("does not fade when it is drawn again with the same figure", () => {
    const { change } = show("£41,400");
    change("£41,400", 2000);
    expect(animations.played).toHaveLength(0);
  });

  it("swaps at once with reduced motion", () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    const { root, change } = show("£41,400");
    change("£52,000", 2000);
    expect(animations.played).toHaveLength(0);
    expect(root?.hasAttribute("data-was")).toBe(false);
  });

  it("draws the old figure alone, without the words spoken for it", () => {
    const { container, rerender } = render(minus("50"));
    now += 2000;
    rerender(minus("80"));
    expect(container.firstElementChild?.getAttribute("data-was")).toBe("−£50");
  });
});

describe("ChangingFigure, how the fade is drawn", () => {
  it("fades the old figure from full to nothing and the new one from nothing to full", () => {
    const { change } = show("£41,400");
    change("£52,000", 2000);
    const [leaving, arriving] = animations.played;
    expect(leaving?.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(leaving?.options.fill).toBe("both");
    expect(arriving?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(arriving?.options.fill).toBe("none");
  });

  it("fades a figure that has stood still for exactly 320ms", () => {
    const { change } = show("£41,400");
    change("£52,000", 320);
    expect(animations.played).toHaveLength(2);
  });

  it("does not fade when the same figure is drawn again by a new element", () => {
    const { rerender } = render(minus("50"));
    now += 2000;
    rerender(minus("50"));
    expect(animations.played).toHaveLength(0);
  });

  it("swaps at once in a browser that cannot animate elements", () => {
    animations.restore();
    const { root, change } = show("£41,400");
    change("£52,000", 2000);
    expect(root?.textContent).toBe("£52,000");
    expect(root?.hasAttribute("data-was")).toBe(false);
  });
});
