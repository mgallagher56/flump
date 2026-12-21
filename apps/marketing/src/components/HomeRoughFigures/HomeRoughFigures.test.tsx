import { render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vite-plus/test";
import type { GsapKit } from "../../motion/loadGsapKit";
import {
  HomeRoughFigures,
  LEGACY_ANCHORS,
  roughFiguresMoment,
  SCROLL_LAG,
} from "./HomeRoughFigures";

const band = (
  <MemoryRouter>
    <HomeRoughFigures />
  </MemoryRouter>
);

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

vi.mock("../../motion/useGsapMoment", () => ({ useGsapMoment: vi.fn() }));

/** A stand-in for GSAP that records the timeline it is asked to build. */
function fakeKit() {
  const calls: Array<{
    method: string;
    target: unknown;
    vars: Record<string, unknown>;
    at?: unknown;
  }> = [];
  const timeline = {
    fromTo: (target: unknown, _from: unknown, vars: Record<string, unknown>, at: unknown) => {
      calls.push({ method: "fromTo", target, vars, at });
      return timeline;
    },
    from: (target: unknown, vars: Record<string, unknown>, at: unknown) => {
      calls.push({ method: "from", target, vars, at });
      return timeline;
    },
  };
  const create = vi.fn((_vars: Record<string, unknown>) => timeline);
  return { kit: { gsap: { timeline: create } } as unknown as GsapKit, create, calls };
}

describe("HomeRoughFigures", () => {
  it("renders the four steps in order, with the line drawn complete and no picture", () => {
    render(band);
    const region = within(screen.getByRole("region", { name: "Start in minutes" }));
    expect(region.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Enter ballpark figures",
      "See where you stand",
      "Add detail when you're ready",
      "Check in once a month",
    ]);
    // The calendar page gave way to the fields and figures (owner, 16 Dec 2026).
    expect(document.querySelector("svg[data-scene]")).toBeNull();
    // No inline style: the line is at full length in the server HTML.
    expect(document.querySelector("[data-steps-line]")?.getAttribute("style")).toBeNull();
  });

  it("puts the five fields in the first step and the three figures in the second, and nothing in the others", () => {
    render(band);
    const steps = screen.getAllByRole("listitem");
    expect(steps).toHaveLength(4);
    const [enter, see, detail, checkIn] = steps.map((s) => within(s));
    expect(enter?.getAllByRole("textbox").length ?? 0).toBe(5);
    expect(enter?.getByRole("group", { name: "Comes in and goes out" })).toBeDefined();
    expect(enter?.getByRole("group", { name: "What you own and owe" })).toBeDefined();
    expect(enter?.queryByRole("term")).toBeNull();
    expect(see?.getAllByRole("term").map((t) => t.textContent)).toEqual([
      "Net worth",
      "Left over each month",
      "Breathing room",
    ]);
    expect(see?.queryByRole("textbox")).toBeNull();
    for (const later of [detail, checkIn]) {
      expect(later?.queryByRole("textbox")).toBeNull();
      expect(later?.queryByRole("term")).toBeNull();
    }
  });

  it("says nothing is saved or sent, and serves the example's figures in the HTML (MK1)", () => {
    const html = renderToString(band);
    expect(html).toContain("Nothing is saved or sent.");
    // The example: 6,000 + 20,000 - 4,000 = £22,000 net worth; take-home on a 35,000 salary
    // 2,393 - 1,900 = £493 left over.
    expect(html).toContain("£22,000");
    expect(html).toContain("£493");
    // The empty anchors keep the old ids ("rough-figures"); the words a visitor reads never say it.
    expect(html.replaceAll(/ id="(rough-figures|where-you-stand)"/g, "")).not.toMatch(/\brough\b/i);
  });

  it("is the band's stop, named Start in minutes, at the hero's anchor", () => {
    render(band);
    const region = screen.getByRole("region", { name: "Start in minutes" });
    expect(region.getAttribute("data-home-section-name")).toBe("Start in minutes");
    expect(region.id).toBe("start");
  });

  it("keeps the old rough-figures and where-you-stand links landing in the band, at its top edge", () => {
    render(band);
    const region = screen.getByRole("region", { name: "Start in minutes" });
    expect([...LEGACY_ANCHORS]).toEqual(["rough-figures", "where-you-stand"]);
    for (const id of LEGACY_ANCHORS) {
      const anchor = document.getElementById(id);
      expect(region.contains(anchor)).toBe(true);
      expect(anchor?.textContent).toBe("");
      expect(anchor?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("ties the line and the circles to scroll, as prototype 11", () => {
    const { container } = render(band);
    const root = htmlElement(container.querySelector("[data-steps]")?.parentElement);
    const { kit, create, calls } = fakeKit();
    vi.stubGlobal("innerHeight", 1000);
    roughFiguresMoment(kit, root);

    // One scroll-linked timeline: the steps.
    expect(create).toHaveBeenCalledTimes(1);
    const steps = create.mock.calls[0]?.[0].scrollTrigger as Record<string, unknown>;
    expect(steps.scrub).toBe(SCROLL_LAG);
    expect(steps.once).toBeUndefined();
    // 0.55 x 1.4 (pace) x 1.4 (steps) x 4/3 (four steps at three steps' pace) screens of 1000px.
    expect((steps.end as () => string)()).toBe("+=1437");

    const [line, ...rest] = calls;
    // The line reaches the last circle 0.8 after the third lights: 3 x 1.1 + 0.8.
    expect(line?.vars.scaleY).toBe(1);
    expect(line?.vars.duration).toBeCloseTo(4.1, 10);
    // Each step: its circle fills, then the step settles, 1.1 units apart.
    const lit = rest.filter((c) => c.vars["--lit"] === 1);
    expect(lit.map((c) => c.at)).toEqual([0, 1.1, 2.2, 3.3000000000000003]);
    const settle = rest.filter((c) => c.vars.x === 0);
    expect(settle).toHaveLength(4);
    // Only each step's title and words move; the fields and figures stay still.
    for (const c of settle) {
      const moved = Array.isArray(c.target) ? c.target.filter((t) => t instanceof Element) : [];
      expect(moved.map((el) => el.tagName)).toEqual(["H3", "P"]);
      expect(moved.some((el) => el.querySelector("input") || el.closest("[data-step-try]"))).toBe(
        false,
      );
    }
    expect(rest).toHaveLength(8);
    vi.unstubAllGlobals();
  });
});
