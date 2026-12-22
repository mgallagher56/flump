import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { GlassOrb, ORB_TONES } from "./GlassOrb";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

describe("GlassOrb", () => {
  it.each(ORB_TONES)("draws a %s orb hidden from assistive technology", (tone) => {
    const { container } = render(<GlassOrb tone={tone} />);
    const orb = htmlElement(container.firstElementChild);
    expect(orb.tagName).toBe("SPAN");
    expect(orb.getAttribute("aria-hidden")).toBe("true");
    expect(orb.getAttribute("data-orb-tone")).toBe(tone);
    expect(orb.textContent).toBe("");
  });

  it("offers the two sets alternating, then the three areas' own colours", () => {
    expect(ORB_TONES).toEqual(["sky", "violet", "teal", "rose", "sage", "apricot", "petrol"]);
  });

  it("keeps the placing class alongside its own", () => {
    const { container } = render(<GlassOrb className="placed" size="lg" tone="rose" />);
    expect(container.firstElementChild?.classList.contains("placed")).toBe(true);
  });
});
