import { readFileSync } from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import type { GlobalStyleObject, SystemStyleObject } from "../../../styled-system/types";
import { domAs } from "../../testing";
import { OrbImage } from "./OrbImage";
import { orbImageGlobalCss } from "./OrbImage.styles";

const globalCss: GlobalStyleObject = orbImageGlobalCss;
const rule = (selector: string): SystemStyleObject => {
  const style = globalCss[selector];
  if (style === undefined) {
    throw new Error(`no style for ${selector}`);
  }
  return style;
};
const ORBS_CSS = readFileSync(path.resolve(__dirname, "../../assets/orbs/orbs.css"), "utf8");

/** What orbs.css declares under a selector. */
const block = (selector: string) => ORBS_CSS.split(`${selector} {`)[1]?.split("}")[0] ?? "";

const orbOf = (container: HTMLElement) => domAs(container.firstElementChild, HTMLElement);

describe("OrbImage", () => {
  it("is decorative: aria-hidden, no role, no name and nothing focusable", () => {
    const { container } = render(<OrbImage tone="sky" />);
    const orb = orbOf(container);
    expect(orb.tagName).toBe("SPAN");
    expect(orb.getAttribute("aria-hidden")).toBe("true");
    expect(orb.hasAttribute("role")).toBe(false);
    expect(orb.hasAttribute("tabindex")).toBe(false);
    expect(orb.children).toHaveLength(0);
    expect(orb.textContent).toBe("");
  });

  it.each([
    ["teal", "teal-light.webp", "teal-dark.webp"],
    ["sky", "sky-light.webp", "sky-dark.webp"],
    ["violet", "violet-light.webp", "violet-dark.webp"],
    ["rose", "rose-light.webp", "rose-dark.webp"],
  ] as const)(
    "hands the %s light and dark images to the theme by custom property",
    (tone, light, dark) => {
      const { container } = render(<OrbImage tone={tone} />);
      const orb = orbOf(container);
      expect(orb.getAttribute("data-orb-tone")).toBe(tone);
      // orbs.css switches the tone's variable by theme; `?no-inline` keeps the bundler from
      // inlining the image.
      expect(block(":root")).toContain(`--orb-${tone}: url("./${light}?no-inline");`);
      expect(block('.dark,\n[data-theme="dark"]')).toContain(
        `--orb-${tone}: url("./${dark}?no-inline");`,
      );
      expect(block(`[data-orb-emphasis][data-orb-tone="${tone}"]`).trim()).toBe(
        `background-image: var(--orb-${tone});`,
      );
      expect(orb.getAttribute("style")).toBeNull();
    },
  );

  it("reserves its box from the size given, and fills its slot when none is given", () => {
    const { container, rerender } = render(<OrbImage size={44} tone="sky" />);
    expect(orbOf(container).style.getPropertyValue("--orb-size")).toBe("44px");
    rerender(<OrbImage tone="sky" />);
    expect(orbOf(container).style.getPropertyValue("--orb-size")).toBe("");
  });

  it("is full strength and free to move by default", () => {
    const { container } = render(<OrbImage tone="teal" />);
    const orb = orbOf(container);
    expect(orb.getAttribute("data-orb-emphasis")).toBe("full");
    expect(rule("[data-orb-emphasis]").opacity).toBeUndefined();
    expect(rule("[data-orb-emphasis]").animation).toBeUndefined();
  });

  it("quiet: 60% and never moves (empty states, onboarding art, the check-in picture)", () => {
    const { container } = render(<OrbImage emphasis="quiet" tone="sky" />);
    const orb = orbOf(container);
    expect(orb.getAttribute("data-orb-emphasis")).toBe("quiet");
    expect(rule('[data-orb-emphasis="quiet"]')).toEqual({
      opacity: "0.6",
      animation: "none!",
    });
  });

  it("still: the error card's orb at 85%, never moves", () => {
    const { container } = render(<OrbImage emphasis="still" size={44} tone="sky" />);
    const orb = orbOf(container);
    expect(orb.getAttribute("data-orb-emphasis")).toBe("still");
    expect(rule('[data-orb-emphasis="still"]')).toEqual({
      opacity: "0.85",
      animation: "none!",
    });
  });

  it("is masked to its disc, and leaves forced colours and print", () => {
    const orb = rule("[data-orb-emphasis]");
    expect(orb.backgroundSize).toBe("140%");
    expect(orb.maskImage).toBe("radial-gradient(closest-side, black 96%, transparent 100%)");
    expect(orb._highContrast).toEqual({ display: "none" });
    expect(orb._print).toEqual({ display: "none" });
  });

  it("passes a slot class through", () => {
    const { container } = render(<OrbImage className="slot" tone="rose" />);
    expect(orbOf(container).classList.contains("slot")).toBe(true);
  });
});
