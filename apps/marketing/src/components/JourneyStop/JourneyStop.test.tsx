import { render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { GsapKit } from "../../motion/loadGsapKit";
import { STOP_ARRIVE_EVENT } from "../../motion/moveToSection";
import type { useGsapMoment } from "../../motion/useGsapMoment";
import { JourneyStop } from "./JourneyStop";
import { JOURNEY_STOPS } from "./journeyStops";
import type { JourneyStopCopy } from "./journeyStops";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

type Setup = Parameters<typeof useGsapMoment>[1];
const moment = vi.hoisted(() => ({ setup: undefined as unknown, deps: undefined as unknown }));
vi.mock("../../motion/useGsapMoment", () => ({
  useGsapMoment: (_ref: unknown, setup: unknown, deps: unknown) => {
    moment.setup = setup;
    moment.deps = deps;
  },
}));

const stopAt = (index: number) => JOURNEY_STOPS[index] as JourneyStopCopy;
const fact = (key: string) => JOURNEY_STOPS.find((stop) => stop.key === key)?.fact;

const tree = (index: number, live = false) => (
  <MemoryRouter>
    <JourneyStop index={index} live={live} stop={stopAt(index)} total={JOURNEY_STOPS.length} />
  </MemoryRouter>
);

const timeline = () => {
  const tl = {
    fromTo: vi.fn((..._args: Array<unknown>) => tl),
    set: vi.fn(() => tl),
    add: vi.fn((..._args: Array<unknown>) => tl),
    timeScale: vi.fn(() => tl),
    duration: vi.fn(() => 2.4),
    eventCallback: vi.fn(() => tl),
    play: vi.fn(() => tl),
    reverse: vi.fn(() => tl),
    progress: vi.fn((..._args: Array<unknown>): unknown => tl),
    pause: vi.fn(() => tl),
  };
  return tl;
};

/** Runs what a scroll trigger was given to do. */
const fire = (
  trigger: ReturnType<typeof fakeKit>["triggers"][number] | undefined,
  name: "onEnter" | "onLeaveBack",
) => {
  (trigger as { [key in typeof name]: () => void })[name]();
};

/** A GSAP stand-in that records what the stop asks for. */
const fakeKit = () => {
  const triggers: Array<Record<string, unknown>> = [];
  const timelines: Array<ReturnType<typeof timeline>> = [];
  const leave = {
    play: vi.fn(),
    reverse: vi.fn(),
    progress: vi.fn((..._args: Array<unknown>): unknown => 0),
    pause: vi.fn(),
  };
  const kit = {
    gsap: {
      timeline: vi.fn(() => {
        const tl = timeline();
        timelines.push(tl);
        return tl;
      }),
      fromTo: vi.fn(() => leave),
      set: vi.fn(),
      delayedCall: vi.fn(() => ({ kill: vi.fn() })),
    },
    ScrollTrigger: {
      create: vi.fn((config: Record<string, unknown>) => triggers.push(config)),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  } as unknown as GsapKit;
  return { kit, triggers, timelines, leave };
};

const runSetup = (
  index: number,
  live: boolean,
  neighbours = false,
  beforeSetup?: (parts: { root: HTMLElement; prev: HTMLElement; next: HTMLElement }) => void,
) => {
  const { container } = render(tree(index, live));
  const root = htmlElement(container.querySelector("section"));
  // Stand-ins for the stops either side, as the journey renders them.
  const prev = document.createElement("section");
  const next = document.createElement("section");
  if (neighbours) {
    prev.setAttribute("data-journey-stop", "");
    next.setAttribute("data-journey-stop", "");
    root.before(prev);
    root.after(next);
  }
  beforeSetup?.({ root, prev, next });
  const fake = fakeKit();
  const cleanup = (moment.setup as Setup)(fake.kit, root);
  return { ...fake, root, cleanup, prev, next };
};

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("JourneyStop", () => {
  it("is a section labelled by its h2, marked for the page's stop control", () => {
    renderToString(tree(1));
    const { container } = render(tree(1));
    const section = screen.getByRole("region", { name: "Budget and breathing room" });
    expect(section).toBe(container.querySelector("section"));
    expect(section.id).toBe("journey-stop-budget");
    expect(section.getAttribute("data-home-section")).toBe("");
    expect(section.getAttribute("data-home-section-name")).toBe("Budget");
    expect(section.getAttribute("data-home-section-line")).toBe("0.02");
    expect(within(section).getByRole("heading", { level: 2 }).textContent).toBe(
      "Budget and breathing room",
    );
  });

  it("shows 'N of 6' in tabular figures beside a decorative orb dot", () => {
    const { container } = render(tree(2));
    const kicker = container.querySelector("[data-stop-kicker]");
    expect(kicker?.textContent).toBe("3 of 6");
    expect(kicker?.querySelector("[data-orb-dot]")?.getAttribute("aria-hidden")).toBe("true");
    expect(kicker?.querySelector("[data-orb-dot]")?.getAttribute("data-orb-dot")).toBe("apricot");
  });

  it("marks the debt stop apricot, as the app's debt section, in its kicker and its travelling orb, never rose", () => {
    // Debt is the third stop (the journey follows money from pay, feature review 9 Dec 2026).
    const { container } = render(tree(2));
    expect(stopAt(2).key).toBe("debt-and-borrowing");
    expect(container.querySelector("[data-orb-dot]")?.getAttribute("data-orb-dot")).toBe("apricot");
    expect(stopAt(2).orbTones).toEqual(["apricot", "sage"]);
    // Each stop arrives in the colour the one before turned to.
    for (let i = 1; i < JOURNEY_STOPS.length; i += 1) {
      expect(stopAt(i).orbTones[0]).toBe(stopAt(i - 1).orbTones[1]);
    }
  });

  it("shows the lead, the fact and the area link", () => {
    render(tree(1));
    expect(
      screen.getByText(
        "Add your income and regular spending to see what is left over each month and how long your savings would cover the essentials.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Start with ballpark figures and swap in your actual ones when it suits you.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "About budget in Flump" }).getAttribute("href")).toBe(
      "/features/budget",
    );
  });

  it("picks each area's fact so the stop never repeats its lead (owner feedback, 16 Dec 2026)", () => {
    expect(fact("budget")).toBe(
      "Start with ballpark figures and swap in your actual ones when it suits you.",
    );
    expect(fact("accounts")).toBe(
      "A short check-in each month keeps your figures current and shows how they change.",
    );
    for (const stop of JOURNEY_STOPS) {
      expect(stop.fact === undefined || !stop.lead.includes(stop.fact)).toBe(true);
    }
  });

  it("gives the last stop no fact line: its tiles carry their own info tips", () => {
    const { container } = render(tree(5));
    expect(stopAt(5).fact).toBeUndefined();
    expect(container.querySelector("[data-stop-panel]")?.querySelectorAll("p")).toHaveLength(2);
    expect(
      screen.queryByText("Breathing room is how long your savings would cover the essentials."),
    ).toBeNull();
  });

  it("ends the journey on Get started, primary, with no invite request", () => {
    render(tree(5));
    const links = screen.getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["Get started"]);
    expect(links[0]?.getAttribute("href")).toMatch(/\/signup$/);
    expect(links[0]?.getAttribute("data-variant")).toBe("primary");
  });

  it("puts the text before the sample in the HTML, the sample swapping sides each stop", () => {
    const { container } = render(tree(1));
    const sides = Array.from(container.querySelectorAll("[data-stop-side]"));
    expect(sides.map((el) => el.getAttribute("data-stop-side"))).toEqual(["text", "sample"]);
    expect(container.querySelector("section")?.getAttribute("data-card-side")).toBe("left");
    render(tree(2));
    expect(document.querySelectorAll("section")[1]?.getAttribute("data-card-side")).toBe("right");
  });

  it("sets up no changeover until the journey is live", () => {
    const { triggers, kit } = runSetup(1, false);
    expect(triggers).toHaveLength(0);
    expect(kit.gsap.timeline).not.toHaveBeenCalled();
    expect(moment.deps).toEqual([false, 1, 6, "pinned"]);
  });

  it("live, hides the pair by opacity until scroll brings its turn, then plays it on time", () => {
    const { triggers, timelines, kit } = runSetup(1, true);
    // The pair's arrive: both sides from hidden by opacity, taking no pointer, links still in the
    // Tab order.
    const [pairTl] = timelines;
    expect(pairTl?.fromTo.mock.calls[0]?.[1]).toEqual({ y: 24, opacity: 0, pointerEvents: "none" });
    expect(triggers).toHaveLength(2);
    const [arriveTrigger, leaveTrigger] = triggers;
    // Never scrubbed: scroll only triggers.
    expect(arriveTrigger?.scrub).toBeUndefined();
    expect(leaveTrigger?.scrub).toBeUndefined();
    // Not yet at the header: it plays on time.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 400,
      bottom: 900,
    } as DOMRect);
    fire(arriveTrigger, "onEnter");
    const arrive = timelines[1];
    expect(arrive?.play).toHaveBeenCalledTimes(1);
    expect(arrive?.progress).not.toHaveBeenCalled();
    fire(arriveTrigger, "onLeaveBack");
    expect(arrive?.reverse).toHaveBeenCalledTimes(1);
    expect(kit.gsap.fromTo).toHaveBeenCalledTimes(1);
  });

  it("sets off half way through the pair before it going, both ways, so the frame is never empty", () => {
    const { triggers, timelines, kit, leave } = runSetup(1, true, true);
    leave.progress.mockReturnValue(1);
    // The leave is 1.54 x 0.45 = 0.693 s, and half of it 0.3465.
    expect(timelines[1]?.add.mock.calls[0]?.[1]).toBeCloseTo(0.3465, 10);
    fire(triggers[1], "onLeaveBack");
    expect(vi.mocked(kit.gsap.delayedCall).mock.calls[0]?.[0]).toBeCloseTo(0.3465, 10);
    expect(leave.reverse).not.toHaveBeenCalled();
  });

  it("comes straight back when scroll turns before the pair is half gone", () => {
    const { triggers, kit, leave } = runSetup(1, true, true);
    leave.progress.mockReturnValue(0.3);
    fire(triggers[1], "onLeaveBack");
    expect(leave.reverse).toHaveBeenCalledTimes(1);
    expect(kit.gsap.delayedCall).not.toHaveBeenCalled();
  });

  it("shows a stop reached by a jump finished at once, its section top already at the header", () => {
    const { triggers, timelines } = runSetup(2, true);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 900,
    } as DOMRect);
    fire(triggers[0], "onEnter");
    expect(timelines[1]?.progress).toHaveBeenCalledWith(1);
    expect(timelines[1]?.play).not.toHaveBeenCalled();
  });

  it("sent STOP_ARRIVE_EVENT by the stop control, shows finished at once: arrived, not left", () => {
    const { root, timelines, leave } = runSetup(2, true, true);
    root.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
    const arrive = timelines[1];
    expect(arrive?.progress).toHaveBeenCalledWith(1);
    expect(arrive?.play).not.toHaveBeenCalled();
    expect(leave.pause).toHaveBeenCalledWith(0);
  });

  it("goes at once when the next stop is shown, and hides at once when the previous one is", () => {
    const { prev, next, timelines, leave } = runSetup(2, true, true);
    next.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
    expect(leave.progress).toHaveBeenCalledWith(1);
    prev.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
    const arrive = timelines[1];
    expect(arrive?.pause).toHaveBeenCalled();
    expect(arrive?.progress).toHaveBeenLastCalledWith(0);
  });

  it("when a link in a pair still to come takes focus, shows it finished and scrolls it to rest", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const { root, timelines, prev } = runSetup(2, true, true);
    const previousGoes = vi.fn();
    prev.addEventListener(STOP_ARRIVE_EVENT, previousGoes);
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue({ top: 700 } as DOMRect);
    const arrive = timelines[1];
    // Not yet arrived.
    arrive?.progress.mockReturnValue(0);
    const shown = vi.fn();
    root.addEventListener(STOP_ARRIVE_EVENT, shown);
    root.querySelector("a")?.focus();
    expect(shown).toHaveBeenCalledTimes(1);
    expect(arrive?.progress).toHaveBeenCalledWith(1);
    // scrollY 0 and no header: its section top.
    expect(scrollTo).toHaveBeenCalledWith({ top: 700, behavior: "auto" });
    vi.unstubAllGlobals();
  });

  it("starts finished when it already holds focus as its motion is set up", () => {
    const { timelines, leave } = runSetup(2, true, true, ({ root }) => {
      root.querySelector("a")?.focus();
    });
    expect(timelines[1]?.progress).toHaveBeenCalledWith(1);
    // Its own pair is not sent away.
    expect(leave.progress).not.toHaveBeenCalledWith(1);
    (document.activeElement as HTMLElement | null)?.blur();
  });

  it("starts hidden, waiting for its turn, when focus is elsewhere as its motion is set up", () => {
    const { timelines, leave } = runSetup(2, true, true, ({ prev }) => {
      prev.tabIndex = -1;
      prev.focus();
    });
    expect(timelines[1]?.progress).not.toHaveBeenCalled();
    expect(leave.progress).not.toHaveBeenCalled();
    (document.activeElement as HTMLElement | null)?.blur();
  });

  it("has gone at once when the next stop already holds focus as its motion is set up", () => {
    const { timelines, leave } = runSetup(2, true, true, ({ next }) => {
      next.tabIndex = -1;
      next.focus();
    });
    expect(leave.progress).toHaveBeenCalledWith(1);
    expect(timelines[1]?.progress).not.toHaveBeenCalled();
    (document.activeElement as HTMLElement | null)?.blur();
  });

  it("leaves focus alone in a stop already shown, and stops listening once torn down", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const { root, timelines, cleanup, leave } = runSetup(2, true, true);
    timelines[1]?.progress.mockReturnValue(1);
    root.querySelector("a")?.focus();
    expect(scrollTo).not.toHaveBeenCalled();
    (document.activeElement as HTMLElement | null)?.blur();
    cleanup?.();
    root.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
    expect(leave.pause).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("lets the last pair stay: no leave and no trigger beyond its arrive", () => {
    const { triggers, kit } = runSetup(5, true);
    expect(triggers).toHaveLength(1);
    expect(kit.gsap.fromTo).not.toHaveBeenCalled();
  });

  it("trims the empty foot of the last frame as soon as the journey is live, before any motion loads", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const bottom = this.hasAttribute("data-stop-frame") ? 1000 : 600;
      return { top: 0, bottom } as DOMRect;
    });
    // No GSAP setup is run here: the trim must not wait for the stop's motion.
    const { container, rerender, unmount } = render(tree(5, true));
    const root = htmlElement(container.querySelector("section"));
    // 1000 − 600 = 400 empty, less 56 kept = 344
    expect(root.style.marginBottom).toBe("-344px");
    // Not live (paused, reduced motion): the plain list keeps its own foot.
    rerender(tree(5, false));
    expect(root.style.marginBottom).toBe("");
    rerender(tree(5, true));
    expect(root.style.marginBottom).toBe("-344px");
    unmount();
  });

  it("never trims a stop that is not the last, or a pair that fills its frame", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      // 40 px empty is under the 56 kept: no pull.
      const bottom = this.hasAttribute("data-stop-frame") ? 1000 : 960;
      return { top: 0, bottom } as DOMRect;
    });
    const fourth = htmlElement(render(tree(4, true)).container.querySelector("section"));
    expect(fourth.style.marginBottom).toBe("");
    const lastStop = htmlElement(render(tree(5, true)).container.querySelector("section"));
    expect(lastStop.style.marginBottom).toBe("0px");
  });
});

describe("JourneyStop with ?stops=scroll", () => {
  /** Sets up stop `index` in scroll mode, with every box at `top` (the window is 768px tall). */
  const scrollSetup = (index: number, top: number) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top,
      bottom: top + 900,
    } as DOMRect);
    const { container } = render(
      <MemoryRouter>
        <JourneyStop
          index={index}
          live
          mode="scroll"
          stop={stopAt(index)}
          total={JOURNEY_STOPS.length}
        />
      </MemoryRouter>,
    );
    const root = htmlElement(container.querySelector("section"));
    const fake = fakeKit();
    const cleanup = (moment.setup as Setup)(fake.kit, root);
    return { ...fake, root, cleanup };
  };

  it("never hides the pair: no arrive or leave, only the sample's moment, played once from below the window and never scrubbed", () => {
    const { triggers, timelines, kit } = scrollSetup(1, 2000);
    expect(moment.deps).toEqual([true, 1, 6, "scroll"]);
    // One timeline, the sample's own, paused until scroll starts it; no pair fade or leave.
    expect(timelines).toHaveLength(1);
    expect(kit.gsap.timeline).toHaveBeenCalledWith({ paused: true, defaults: { ease: "calm" } });
    expect(kit.gsap.fromTo).not.toHaveBeenCalled();
    expect(triggers).toHaveLength(1);
    const [trigger] = triggers as Array<{ start: string; once: boolean; onEnter: () => void }>;
    expect(trigger).toMatchObject({ start: "top bottom", once: true });
    expect((trigger as Record<string, unknown>).scrub).toBeUndefined();
    trigger?.onEnter();
    expect(timelines[0]?.play).toHaveBeenCalledTimes(1);
  });

  it("shows the sample finished when it is already in the window as the stop is set up", () => {
    const { triggers, timelines } = scrollSetup(1, 300);
    expect(timelines).toHaveLength(0);
    expect(triggers).toHaveLength(0);
  });

  it("sent STOP_ARRIVE_EVENT by the stop control, finishes the sample at once", () => {
    const { root, timelines } = scrollSetup(1, 2000);
    root.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
    expect(timelines[0]?.progress).toHaveBeenCalledWith(1);
  });

  it("when focus moves into a stop outside its hold, scrolls it to the hold; inside it, leaves the page alone", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const { root, cleanup } = scrollSetup(2, 2000);
    root.querySelector("a")?.focus();
    // scrollY 0 and no header: its section top, the start of its hold.
    expect(scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: "auto" });
    (document.activeElement as HTMLElement | null)?.blur();
    scrollTo.mockClear();
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue({ top: 0 } as DOMRect);
    root.querySelector("a")?.focus();
    expect(scrollTo).not.toHaveBeenCalled();
    (document.activeElement as HTMLElement | null)?.blur();
    cleanup?.();
    vi.unstubAllGlobals();
  });
});
