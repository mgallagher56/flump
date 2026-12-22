import { render, screen } from "@testing-library/react";
import { useRef } from "react";
import type { FC } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fakeAnimations } from "../testing/fakeAnimations";
import { useSlidingMarker } from "./useSlidingMarker";

const PLACES: Record<string, { x: number; width: number }> = {
  track: { x: 100, width: 300 },
  Home: { x: 100, width: 50 },
  Budget: { x: 160, width: 80 },
  Income: { x: 250, width: 60 },
};

const Bar: FC<{ current: string | null }> = ({ current }) => {
  const ref = useRef<HTMLDivElement>(null);
  useSlidingMarker(ref, { selector: '[aria-current="page"]', current });
  return (
    <div data-testid="track" ref={ref}>
      {["Home", "Budget", "Income"].map((name) => (
        <a aria-current={name === current ? "page" : undefined} href="/" key={name}>
          {name}
        </a>
      ))}
    </div>
  );
};

let animations = fakeAnimations();

beforeEach(() => {
  animations = fakeAnimations();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const place = PLACES[this.getAttribute("data-testid") ?? this.textContent ?? ""];
    return new DOMRect(place?.x ?? 0, 0, place?.width ?? 0, 32);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  animations.restore();
  document.documentElement.removeAttribute("data-motion");
});

describe("useSlidingMarker", () => {
  it("draws the first choice still, then slides the marker to the next one", () => {
    const { rerender } = render(<Bar current="Home" />);
    expect(animations.played).toHaveLength(0);

    rerender(<Bar current="Budget" />);
    expect(animations.played).toHaveLength(1);
    const [slide] = animations.played;
    expect(slide?.element).toBe(screen.getByText("Budget"));
    expect(slide?.keyframes).toEqual([
      { transform: "translate(-60px, 0px)", width: "50px", height: "32px" },
      { transform: "translate(0px, 0px)", width: "80px", height: "32px" },
    ]);
    expect(slide?.options).toEqual({
      duration: 200,
      easing: "cubic-bezier(0.2, 0.6, 0.2, 1)",
      pseudoElement: "::before",
    });
  });

  it("carries on from where it has got to when the choice changes part-way", () => {
    const { rerender } = render(<Bar current="Home" />);
    rerender(<Bar current="Budget" />);
    for (const slide of animations.played) {
      slide.progress = 0.5;
    }
    rerender(<Bar current="Income" />);
    // Half way from Home (0, 50 wide) to Budget (60, 80 wide); Income is at 150.
    expect(animations.played.at(-1)?.keyframes[0]).toEqual({
      transform: "translate(-120px, 0px)",
      width: "65px",
      height: "32px",
    });
  });

  it("leaves from the last item once the slide before has landed", () => {
    const { rerender } = render(<Bar current="Home" />);
    rerender(<Bar current="Budget" />);
    animations.played[0]?.finish();
    rerender(<Bar current="Income" />);
    expect(animations.played.at(-1)?.keyframes[0]).toEqual({
      transform: "translate(-90px, 0px)",
      width: "80px",
      height: "32px",
    });
  });

  it("stays still when nothing was current before, or the choice did not change", () => {
    const { rerender } = render(<Bar current={null} />);
    rerender(<Bar current="Home" />);
    rerender(<Bar current="Home" />);
    expect(animations.played).toHaveLength(0);
  });

  it("moves at once with reduced motion", () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    const { rerender } = render(<Bar current="Home" />);
    rerender(<Bar current="Budget" />);
    expect(animations.played).toHaveLength(0);
  });
});
