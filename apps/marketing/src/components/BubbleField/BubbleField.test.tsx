import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BUBBLE_LAYOUTS, BubbleField } from "./BubbleField";
import { BUBBLE_PLACES } from "./BubbleField.styles";

const sets = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("[data-bubble-set]")).map((b) =>
    b.getAttribute("data-bubble-set"),
  );

describe("BubbleField", () => {
  it("is decoration only: hidden from assistive technology, with one bubble per layout entry", () => {
    const { container } = render(<BubbleField layout="b" />);
    const layer = container.querySelector("[data-bubble-field]");
    expect(layer?.getAttribute("aria-hidden")).toBe("true");
    expect(layer?.getAttribute("data-bubble-field")).toBe("b");
    expect(layer?.querySelectorAll("span")).toHaveLength(BUBBLE_LAYOUTS.b.length);
  });

  it("alternates the two orb sets by default, large bubble first in sky and teal", () => {
    const { container } = render(<BubbleField layout="a" />);
    expect(sets(container)).toEqual(["skyTeal", "violetRose", "skyTeal"]);
  });

  it("uses one set throughout when asked", () => {
    const { container } = render(<BubbleField layout="a" sets="violetRose" />);
    expect(sets(container)).toEqual(["violetRose", "violetRose", "violetRose"]);
  });

  it("keeps prototype 11's sizes, largest first, with a place for every bubble", () => {
    expect(BUBBLE_LAYOUTS.a.map((b) => b.size)).toEqual([260, 120, 70]);
    expect(BUBBLE_LAYOUTS.b.map((b) => b.size)).toEqual([300, 96, 54]);
    expect(BUBBLE_LAYOUTS.c.map((b) => b.size)).toEqual([180, 80]);
    expect(BUBBLE_LAYOUTS.d.map((b) => b.size)).toEqual([240, 110, 60]);
    for (const layout of ["a", "b", "c", "d"] as const) {
      expect(BUBBLE_PLACES[layout]).toHaveLength(BUBBLE_LAYOUTS[layout].length);
    }
  });

  it("marks the size on each bubble, so the server HTML holds the still field", () => {
    const { container } = render(<BubbleField layout="c" />);
    expect(
      Array.from(container.querySelectorAll("[data-bubble-size]")).map((b) =>
        b.getAttribute("data-bubble-size"),
      ),
    ).toEqual(["180", "80"]);
  });
});

describe("BubbleField spots", () => {
  it("draws a page's own spots instead of the layout, each with its place class", () => {
    const { container } = render(
      <BubbleField
        fit="hero"
        spots={[
          { set: "skyTeal", show: "wide", place: "place-a" },
          { set: "violetRose", show: "phone", place: "place-b" },
        ]}
      />,
    );
    const field = container.querySelector("[data-bubble-field]");
    expect(field?.getAttribute("data-bubble-field")).toBe("spots");
    expect(field?.getAttribute("aria-hidden")).toBe("true");
    const spots = Array.from(field?.querySelectorAll<HTMLElement>("span") ?? []);
    expect(spots.map((s) => s.dataset.bubbleSet)).toEqual(["skyTeal", "violetRose"]);
    expect(spots.map((s) => s.dataset.bubbleShow)).toEqual(["wide", "phone"]);
    expect(spots[0]?.classList.contains("place-a")).toBe(true);
    expect(spots[1]?.classList.contains("place-b")).toBe(true);
    // No inline style: the place is in the stylesheet, so the server HTML is the still field.
    expect(spots.some((s) => s.hasAttribute("style"))).toBe(false);
  });
});
