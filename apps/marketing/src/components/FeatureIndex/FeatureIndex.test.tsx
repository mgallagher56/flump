import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { toggleLine } from "../../utils/calmDetails";
import { FEATURE_GROUPS, openFeatureGroups } from "../../utils/featureIndex";
import { FeatureIndex, openFeatureLine } from "./FeatureIndex";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

/** The lines the page shows here: no open areas are read, so none with its own switch. */
const SHOWN_LINES = openFeatureGroups().flatMap((group) => group.lines);

const detailsOf = (id: string) => {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLDetailsElement)) {
    throw new Error(`No details #${id}`);
  }
  return element;
};

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("FeatureIndex", () => {
  it("renders every group as a labelled section with its lines, all closed at rest", () => {
    render(<FeatureIndex />);
    for (const group of openFeatureGroups()) {
      const section = screen.getByRole("region", { name: group.name });
      expect(within(section).getAllByRole("listitem")).toHaveLength(group.lines.length);
    }
    expect(screen.getAllByRole("region")).toHaveLength(FEATURE_GROUPS.length);
    const all = SHOWN_LINES.map((line) => detailsOf(line.id));
    expect(all).toHaveLength(SHOWN_LINES.length);
    expect(all.filter((details) => details.open)).toEqual([]);
  });

  it("shows each line's name and short line in its summary, and the detail only inside", () => {
    render(<FeatureIndex />);
    const summary = detailsOf("breathing-room").querySelector("summary");
    expect(summary?.textContent).toBe(
      "Breathing roomFind out how long your savings would cover the essentials",
    );
    const link = within(detailsOf("breathing-room")).getByRole("link", {
      name: "More on the Budget page",
      hidden: true,
    });
    expect(link.getAttribute("href")).toBe("/features/budget#see-it");
  });

  it("says what needs Flump Plus only once Plus is open", () => {
    const note = "Keeping an order of your goals is part of Flump Plus.";
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["yearPlan", "goalsInOrder"]);
    const { unmount } = render(<FeatureIndex />);
    expect(detailsOf("goals-in-order").textContent).not.toContain(note);
    unmount();
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["yearPlan", "goalsInOrder", "plus"]);
    render(<FeatureIndex />);
    expect(detailsOf("goals-in-order").textContent).toContain(note);
  });

  it("opens a line when its summary is clicked and closes it on a second click, natively where it cannot animate", () => {
    // No Web Animations API: the details element toggles itself.
    const animate = HTMLElement.prototype.animate;
    (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
    render(<FeatureIndex />);
    const details = detailsOf("net-worth");
    const summary = htmlElement(details.querySelector("summary"));
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    fireEvent.click(summary);
    expect(details.open).toBe(false);
    HTMLElement.prototype.animate = animate;
  });

  it("opens a line to its height on time and closes it only when the closing has finished", () => {
    render(<FeatureIndex />);
    const details = detailsOf("net-worth");
    const panel = htmlElement(details.querySelector("[data-line-panel]"));
    const runs: Array<{ frames: Array<Keyframe>; finish: () => void }> = [];
    panel.animate = (frames: Array<Keyframe>) => {
      const run = { frames, finish: () => {}, onfinish: null as null | (() => void) };
      run.finish = () => run.onfinish?.();
      runs.push(run);
      return run as unknown as Animation;
    };
    panel.getAnimations = () => [];
    expect(toggleLine(details)).toBe(true);
    expect(details.open).toBe(true);
    expect(runs[0]?.frames.map((f) => f.opacity)).toEqual([0, 1]);
    expect(runs[0]?.frames[0]?.height).toBe("0px");
    expect(toggleLine(details)).toBe(true);
    // Still open while it closes, so the panel can shrink in view.
    expect(details.open).toBe(true);
    expect(details.dataset.state).toBe("closed");
    expect(runs[1]?.frames.map((f) => f.height)).toEqual([`${panel.offsetHeight}px`, "0px"]);
    runs[1]?.finish();
    expect(details.open).toBe(false);
    expect(details.dataset.state).toBeUndefined();
  });

  it("opens and closes a line at once on a still page (a story's rest state), never animating", () => {
    render(
      <StillMotionProvider>
        <FeatureIndex />
      </StillMotionProvider>,
    );
    const details = detailsOf("net-worth");
    const panel = htmlElement(details.querySelector("[data-line-panel]"));
    let animated = 0;
    panel.animate = () => {
      animated += 1;
      return { onfinish: null } as unknown as Animation;
    };
    const summary = htmlElement(details.querySelector("summary"));
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    fireEvent.click(summary);
    expect(details.open).toBe(false);
    expect(animated).toBe(0);
  });

  it("opens a line again when it is clicked while closing", () => {
    render(<FeatureIndex />);
    const details = detailsOf("net-worth");
    const panel = htmlElement(details.querySelector("[data-line-panel]"));
    const runs: Array<Array<Keyframe>> = [];
    panel.animate = (frames: Array<Keyframe>) => {
      runs.push(frames);
      return { onfinish: null } as unknown as Animation;
    };
    panel.getAnimations = () => [];
    toggleLine(details);
    toggleLine(details);
    expect(details.dataset.state).toBe("closed");
    // The closing never finished: the next click opens it, not closes it again.
    toggleLine(details);
    expect(details.open).toBe(true);
    expect(details.dataset.state).toBe("open");
    expect(runs[2]?.map((f) => f.opacity)).toEqual([0, 1]);
  });

  it("opens and focuses the line named by the hash on load, and no other", () => {
    window.history.replaceState(null, "", "/features#pay-extra");
    render(<FeatureIndex />);
    expect(detailsOf("pay-extra").open).toBe(true);
    expect(document.activeElement).toBe(detailsOf("pay-extra").querySelector("summary"));
    expect(detailsOf("net-worth").open).toBe(false);
  });

  it("renders and opens nothing when the hash is malformed", () => {
    window.history.replaceState(null, "", "/features#%E0");
    render(<FeatureIndex />);
    expect(screen.getByRole("heading", { level: 3, name: "Budget" })).toBeDefined();
    expect(SHOWN_LINES.some((line) => detailsOf(line.id).open)).toBe(false);
  });

  it("opens a line when the hash changes later, and ignores a hash that is not a line", () => {
    render(<FeatureIndex />);
    act(() => {
      window.history.replaceState(null, "", "/features#group-budget");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(SHOWN_LINES.some((line) => detailsOf(line.id).open)).toBe(false);
    act(() => {
      window.history.replaceState(null, "", "/features#retirement-plan");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(detailsOf("retirement-plan").open).toBe(true);
  });

  it("carries the quiet label Off by default on Self Assessment, and none on Connect AI", () => {
    render(<FeatureIndex />);
    expect(detailsOf("ask-ai").querySelector("summary")?.textContent).toBe(
      "Ask an AI assistantAsk about your saved figures in your own words",
    );
    expect(detailsOf("self-assessment").querySelector("summary")?.textContent).toContain(
      "Off by default",
    );
    expect(detailsOf("take-home-pay").querySelector("summary")?.textContent).not.toMatch(
      /Off by default/,
    );
  });

  it.each([
    ["the build read no list", null],
    ["the list was read without it", ["pay", "connectAi"]],
  ])(
    "leaves the work log and invoices out while %s, and still shows Connect AI",
    (_when, areas) => {
      vi.stubGlobal("__FLUMP_OPEN_AREAS__", areas);
      render(<FeatureIndex />);
      expect(document.getElementById("work-log")).toBeNull();
      expect(document.getElementById("invoices")).toBeNull();
      expect(detailsOf("ask-ai").querySelector("summary")?.textContent).toMatch(/^Ask an AI/);
    },
  );

  it("shows the work log and invoices under Income once workLog is on for everyone", () => {
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", ["workLog"]);
    render(<FeatureIndex />);
    const income = screen.getByRole("region", { name: "Income" });
    expect(income.contains(detailsOf("work-log"))).toBe(true);
    expect(income.contains(detailsOf("invoices"))).toBe(true);
  });

  it("links a group heading only when given a page for it", () => {
    render(<FeatureIndex groupHrefs={{ budget: "/features/budget" }} />);
    const budget = screen.getByRole("heading", { level: 3, name: "Budget" });
    expect(within(budget).getByRole("link").getAttribute("href")).toBe("/features/budget");
    const home = screen.getByRole("heading", { level: 3, name: "Home and setup" });
    expect(within(home).queryByRole("link")).toBeNull();
  });
});

describe("openFeatureLine", () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion;
    document.body.innerHTML = "";
  });

  it("jumps without a smooth scroll when the header's Reduce motion is on", () => {
    document.body.innerHTML =
      '<details id="breathing-room"><summary>Breathing room</summary></details>';
    const line = document.getElementById("breathing-room") as HTMLDetailsElement;
    const scroll = vi.fn();
    line.scrollIntoView = scroll;
    document.documentElement.dataset.motion = "reduce";
    openFeatureLine("breathing-room");
    expect(line.open).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ block: "start", behavior: "auto" });
  });

  it("scrolls smoothly when motion is allowed", () => {
    document.body.innerHTML =
      '<details id="breathing-room"><summary>Breathing room</summary></details>';
    const line = document.getElementById("breathing-room") as HTMLDetailsElement;
    const scroll = vi.fn();
    line.scrollIntoView = scroll;
    openFeatureLine("breathing-room");
    expect(scroll).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
  });
});
