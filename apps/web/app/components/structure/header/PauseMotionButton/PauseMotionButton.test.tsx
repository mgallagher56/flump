import { MOTION_ATTRIBUTE } from "@repo/ui";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PauseMotionButton } from "./PauseMotionButton";
import { pauseMotionGlobalCss } from "./PauseMotionButton.styles";

/** The button's global CSS rule, keyed on its `data-pause-motion`. */
const BUTTON = pauseMotionGlobalCss["[data-pause-motion]"] as Record<string, unknown>;

const root = document.documentElement;

const stubSystem = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => stubSystem(false));

afterEach(() => {
  // Unmount first: the button watches the page's motion attribute, so clearing it while mounted
  // would update the button after the test.
  cleanup();
  vi.unstubAllGlobals();
  root.removeAttribute(MOTION_ATTRIBUTE);
  localStorage.clear();
});

const button = () => screen.getByRole("button", { name: "Pause motion" });

describe("PauseMotionButton (spec 5.4, R5)", () => {
  it("is a real button named Pause motion with a visible label, off to start", () => {
    render(<PauseMotionButton />);
    const b = button();
    expect(b.tagName).toBe("BUTTON");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.getAttribute("aria-pressed")).toBe("false");
    expect(b.getAttribute("title")).toBe("Pause motion");
    expect(b.textContent).toBe("Pause motion");
    // Both glyphs are in the markup from the server render on; CSS shows one (see below).
    const glyphs = [...b.querySelectorAll("[data-glyph] > svg")];
    expect(glyphs.map((g) => g.parentElement?.getAttribute("data-glyph"))).toEqual([
      "pause",
      "play",
    ]);
    expect(glyphs[0].getAttribute("class")).toContain("lucide-pause");
    expect(glyphs[1].getAttribute("class")).toContain("lucide-play");
    for (const g of glyphs) {
      expect(g.getAttribute("aria-hidden")).toBe("true");
      expect(g.getAttribute("data-stamp")).toBe("small");
    }
  });

  it("pressed, stops motion for this page and later visits; pressed again, undoes both", async () => {
    render(<PauseMotionButton />);
    await act(async () => fireEvent.click(button()));
    expect(root.getAttribute(MOTION_ATTRIBUTE)).toBe("reduce");
    expect(localStorage.getItem("flump-motion")).toBe("reduce");
    expect(button().getAttribute("aria-pressed")).toBe("true");
    // The name and the tooltip stay the same (WCAG 2.5.3); aria-pressed carries the state.
    expect(button().getAttribute("title")).toBe("Pause motion");
    expect(button().textContent).toBe("Pause motion");
    await act(async () => fireEvent.click(button()));
    expect(root.hasAttribute(MOTION_ATTRIBUTE)).toBe(false);
    expect(localStorage.getItem("flump-motion")).toBeNull();
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().getAttribute("title")).toBe("Pause motion");
  });

  it("shows pressed when the page opened with the choice already applied", () => {
    root.setAttribute(MOTION_ATTRIBUTE, "reduce");
    render(<PauseMotionButton />);
    expect(button().getAttribute("aria-pressed")).toBe("true");
  });

  it("takes its pressed look and its Play glyph from the pre-paint attribute in CSS, so hydration flips nothing", () => {
    // Before script runs the server's aria-pressed is false, so the look must not read it.
    expect(BUTTON._pressed).toBeUndefined();
    expect(BUTTON["html[data-motion=reduce] &"]).toEqual({
      borderColor: "primary",
      color: "primary",
    });
    expect(BUTTON["& > [data-glyph]"]).toEqual({ display: "inline-flex" });
    expect(BUTTON["html:not([data-motion=reduce]) & > [data-glyph=play]"]).toEqual({
      display: "none",
    });
    expect(BUTTON["html[data-motion=reduce] & > [data-glyph=pause]"]).toEqual({ display: "none" });
  });

  it("is absent when the device already asks for reduced motion (R5)", () => {
    stubSystem(true);
    render(<PauseMotionButton />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps a 44px target on a phone and on any touch screen, 36px high only for a fine pointer", () => {
    render(<PauseMotionButton />);
    expect(button().hasAttribute("data-pause-motion")).toBe(true);
    expect(BUTTON.width).toBe("44px");
    expect(BUTTON.height).toBe("44px");
    expect(BUTTON.minHeight).toBe("44px");
    expect(BUTTON["@media (min-width: 48rem) and (hover: hover) and (pointer: fine)"]).toEqual({
      minHeight: "36px",
    });
  });

  it("hides itself before script runs where no orb moves: reduced motion, or no orb group on the page", () => {
    render(<PauseMotionButton />);
    expect(button().hasAttribute("data-pause-motion")).toBe(true);
    expect(BUTTON._motionReduce).toEqual({ display: "none" });
    expect(BUTTON["html:not(:has([data-orb-group])) &"]).toEqual({ display: "none" });
  });

  it("is the 44px round button with its label hidden from navWide to navRoomy, where every group is inline", () => {
    const LABEL = pauseMotionGlobalCss["[data-pause-motion] > span:not([data-glyph])"] as Record<
      string,
      unknown
    >;
    expect(BUTTON._navWide).toEqual({ width: "44px", height: "44px", paddingInline: "0" });
    expect(BUTTON._navRoomy).toEqual({ width: "auto", height: "auto", paddingInline: "3" });
    expect(LABEL._navWide).toEqual({
      position: "absolute",
      width: "1px",
      height: "1px",
      overflow: "hidden",
      clipPath: "inset(50%)",
    });
    expect(LABEL._navRoomy).toEqual({
      position: "static",
      width: "auto",
      height: "auto",
      overflow: "visible",
      clipPath: "none",
    });
  });
});
