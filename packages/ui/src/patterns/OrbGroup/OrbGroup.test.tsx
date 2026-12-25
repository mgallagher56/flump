import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { GlobalStyleObject, SystemStyleObject } from "../../../styled-system/types";
import { REDUCE_MOTION_ATTRIBUTE } from "../../hooks/usePrefersReducedMotion";
import { domAs } from "../../testing";
import { ORB_TONES_BY_AREA, OrbGroup } from "./OrbGroup";
import type { OrbArea } from "./OrbGroup";
import { orbGroupGlobalCss } from "./OrbGroup.styles";

const css: GlobalStyleObject = orbGroupGlobalCss;
/** The global style for a selector, failing clearly when the styles do not define it. */
const at = (selector: string): SystemStyleObject => {
  const style = css[selector];
  if (style === undefined) {
    throw new Error(`no style for ${selector}`);
  }
  return style;
};
const slot = (n: number): SystemStyleObject => at(`[data-orb="${n}"]`);

/*
 * The header orbs drift only while the device allows motion, the person has not paused it, the
 * group is on screen and the tab shows (G6, R5; spec 5.2 and 5.3). Off screen or in a hidden tab
 * the drift holds its phase; under reduced motion or the Pause motion choice it stops at rest.
 */

let systemReduce = false;
const mediaListeners = new Set<() => void>();
function stubSystem(reduce: boolean) {
  systemReduce = reduce;
  for (const l of [...mediaListeners]) {
    l();
  }
}

type IoCallback = (entries: Array<{ isIntersecting: boolean }>) => void;
let ioCallback: IoCallback | undefined;
let visible = true;

beforeEach(() => {
  systemReduce = false;
  visible = true;
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return systemReduce && query === "(prefers-reduced-motion: reduce)";
    },
    media: query,
    addEventListener: (_: string, l: () => void) => mediaListeners.add(l),
    removeEventListener: (_: string, l: () => void) => mediaListeners.delete(l),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IoCallback) {
        ioCallback = callback;
      }
      observe() {
        ioCallback?.([{ isIntersecting: visible }]);
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  mediaListeners.clear();
  ioCallback = undefined;
  document.documentElement.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
});

const groupOf = (container: HTMLElement) =>
  domAs(container.querySelector("[data-orb-group]"), HTMLElement);
const stateOf = (container: HTMLElement) => groupOf(container).getAttribute("data-motion-state");

describe("OrbGroup", () => {
  it("is one aria-hidden ornament of three orbs with nothing focusable inside", () => {
    const { container } = render(<OrbGroup area="home" />);
    const group = groupOf(container);
    expect(group.getAttribute("aria-hidden")).toBe("true");
    const orbs = group.querySelectorAll("[data-orb]");
    expect([...orbs].map((o) => o.getAttribute("data-orb"))).toEqual(["1", "2", "3"]);
    expect(group.querySelectorAll("a, button, input, select, textarea, [tabindex]")).toHaveLength(
      0,
    );
    expect(group.textContent).toBe("");
  });

  it.each([
    ["home", ["sky", "violet", "teal"]],
    ["settings", ["sky", "violet", "teal"]],
    ["other", ["sky", "violet", "teal"]],
    ["onboarding", ["sky", "violet", "teal"]],
    ["accounts", ["teal", "sky", "violet"]],
    ["budget", ["rose", "sky", "teal"]],
    ["pay", ["rose", "sky", "teal"]],
    ["debt", ["violet", "teal", "sky"]],
    ["mortgage", ["teal", "sky", "violet"]],
    ["savings", ["teal", "sky", "violet"]],
    ["pension", ["sky", "violet", "teal"]],
  ] as const)("gives %s its own three images (spec 4)", (area, tones) => {
    expect(ORB_TONES_BY_AREA[area as OrbArea]).toEqual(tones);
    const { container } = render(<OrbGroup area={area} />);
    const shown = [...groupOf(container).querySelectorAll("[data-orb]")].map((o) =>
      o.getAttribute("data-orb-tone"),
    );
    expect(shown).toEqual(tones);
  });

  it("never puts rose on debt (A4)", () => {
    expect(ORB_TONES_BY_AREA.debt).not.toContain("rose");
  });

  it("runs on screen in a showing tab with motion allowed", () => {
    const { container } = render(<OrbGroup area="accounts" />);
    expect(stateOf(container)).toBe("running");
  });

  it("pauses off screen, keeping its phase, and runs again when back", () => {
    visible = false;
    const { container } = render(<OrbGroup area="accounts" />);
    expect(stateOf(container)).toBe("paused");
    act(() => ioCallback?.([{ isIntersecting: true }]));
    expect(stateOf(container)).toBe("running");
    act(() => ioCallback?.([{ isIntersecting: false }]));
    expect(stateOf(container)).toBe("paused");
  });

  it("pauses while the tab is hidden", () => {
    const { container } = render(<OrbGroup area="accounts" />);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(stateOf(container)).toBe("paused");
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(stateOf(container)).toBe("running");
  });

  it("is still, at rest, when the device asks for reduced motion", () => {
    systemReduce = true;
    const { container } = render(<OrbGroup area="accounts" />);
    expect(stateOf(container)).toBe("still");
    act(() => stubSystem(false));
    expect(stateOf(container)).toBe("running");
  });

  it("is still, at rest, under the Pause motion choice, and runs again when it is lifted", async () => {
    document.documentElement.setAttribute(REDUCE_MOTION_ATTRIBUTE, "reduce");
    const { container } = render(<OrbGroup area="accounts" />);
    expect(stateOf(container)).toBe("still");
    await act(async () => {
      document.documentElement.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
    });
    expect(stateOf(container)).toBe("running");
  });

  it("animates transform and translate only, held while paused and absent while still", () => {
    const drift = at("[data-orb]")._motionSafe;
    const notChosenStill = "html:not([data-motion=reduce])";
    // Across and up-or-down a quarter cycle apart, so each orb circles and never stops.
    expect(drift?.[`${notChosenStill} :not([data-motion-state=still]) > &`]).toEqual({
      animation:
        "drift token(durations.drift) token(easings.drift) infinite both, driftCross token(durations.drift) token(easings.drift) infinite both",
      animationDelay:
        "calc(token(durations.drift) * var(--orb-phase, 0)), calc(token(durations.drift) * (var(--orb-phase, 0) - 0.25))",
    });
    // As specific as the rule above and after it, or its shorthand would set the drift going again.
    const paused = `${notChosenStill} [data-motion-state=paused] > &`;
    expect(drift?.[paused]).toEqual({ animationPlayState: "paused" });
    expect(Object.keys(drift ?? {}).at(-1)).toBe(paused);
    // No blur and no blend mode on any orb (performance limits).
    expect(JSON.stringify(orbGroupGlobalCss)).not.toMatch(/filter|blend|will-change/i);
  });

  it("phases each orb apart as a share of the drift token", () => {
    expect(slot(1)["--orb-phase"]).toBeUndefined();
    // 1.2s and 2.1s into a 16s cycle (spec 5.2).
    expect(slot(2)["--orb-phase"]).toBe("-0.075");
    expect(slot(3)["--orb-phase"]).toBe("-0.13125");
  });

  it("the bubbles behind the cards show on screen only, never in print or forced colours", () => {
    const bubbles = Object.entries(css).filter(([selector]) => /::(before|after)/.test(selector));
    expect(bubbles).toHaveLength(5);
    for (const [, style] of bubbles) {
      expect(Object.keys(style ?? {})).toHaveLength(1);
      expect(Object.keys(style ?? {})[0]).toMatch(/^@media screen and \(forced-colors: none\)/);
    }
  });

  it("a debt card's bubbles are never rose (A4)", () => {
    expect(at("[data-section-card=debt]")).toEqual({ "--orb-rose": "var(--orb-violet)" });
  });
});
