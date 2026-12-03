import { MOTION_ATTRIBUTE } from "@repo/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
    expect(b.querySelector("svg")?.getAttribute("class")).toContain("lucide-pause");
    expect(b.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(b.querySelector("svg")?.getAttribute("data-stamp")).toBe("small");
  });

  it("pressed, stops motion for this page and later visits, and offers Play; pressed again, undoes both", async () => {
    render(<PauseMotionButton />);
    await act(async () => fireEvent.click(button()));
    expect(root.getAttribute(MOTION_ATTRIBUTE)).toBe("reduce");
    expect(localStorage.getItem("flump-motion")).toBe("reduce");
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(button().getAttribute("title")).toBe("Play motion");
    // The name stays the same; aria-pressed carries the state.
    expect(button().textContent).toBe("Pause motion");
    expect(button().querySelector("svg")?.getAttribute("class")).toContain("lucide-play");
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
    const LABEL = pauseMotionGlobalCss["[data-pause-motion] > span"] as Record<string, unknown>;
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
