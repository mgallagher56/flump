// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { GsapKit } from "../loadGsapKit";
import { MOMENT_END } from "./arrive";
import {
  arriveMoment,
  dealEachMoment,
  dealInMoment,
  setPieceMoment,
  unstackMoment,
} from "./bandMoments";

// The marketing calm scale (packages/tokens motion.ts): entry 1540ms, stagger 196ms.

const fakeKit = () => {
  const tl = {
    set: vi.fn(),
    timeScale: vi.fn(),
    duration: vi.fn(() => MOMENT_END),
    eventCallback: vi.fn(),
    play: vi.fn(),
  };
  const gsap = { from: vi.fn(), set: vi.fn(), timeline: vi.fn(() => tl) };
  const ScrollTrigger = { create: vi.fn() };
  return { kit: { gsap, ScrollTrigger } as unknown as GsapKit, gsap, tl, ScrollTrigger };
};

const rootWith = (items: Array<unknown>, top: () => number = () => 0) =>
  ({
    querySelectorAll: vi.fn(() => items),
    getBoundingClientRect: vi.fn(() => ({ top: top() })),
  }) as unknown as HTMLElement;

describe("arriveMoment", () => {
  it("brings the band's items up from a short rise and a fade, in turn, once, on time, clearing at rest", () => {
    const { kit, gsap } = fakeKit();
    const root = rootWith(["a", "b"]);
    arriveMoment("[data-arrive-item]", 12)(kit, root);
    expect(root.querySelectorAll).toHaveBeenCalledWith("[data-arrive-item]");
    expect(gsap.from).toHaveBeenCalledWith(["a", "b"], {
      y: 12,
      opacity: 0,
      // Half of 1.54
      duration: 0.77,
      stagger: 0.196,
      ease: "calm",
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: root, start: "top 86%", once: true },
    });
  });

  it("does nothing for a band with no items", () => {
    const { kit, gsap } = fakeKit();
    arriveMoment("x")(kit, rootWith([]));
    expect(gsap.from).not.toHaveBeenCalled();
  });
});

describe("dealInMoment and dealEachMoment", () => {
  it("deals a list in, 12px and a fade, staggered from the list's own trigger", () => {
    const { kit, gsap } = fakeKit();
    const root = rootWith(["a", "b"]);
    dealInMoment("li")(kit, root);
    expect(gsap.from).toHaveBeenCalledTimes(1);
    expect(gsap.from.mock.calls[0]?.[1]).toMatchObject({
      y: 12,
      duration: 0.77,
      stagger: 0.196,
      scrollTrigger: { trigger: root, start: "top 90%", once: true },
    });
  });

  it("deals each item in on its own trigger, so a long list arrives as it is read", () => {
    const { kit, gsap } = fakeKit();
    dealEachMoment("section")(kit, rootWith(["a", "b", "c"]));
    expect(gsap.from.mock.calls.map((call) => call[1].scrollTrigger.trigger)).toEqual([
      "a",
      "b",
      "c",
    ]);
    for (const call of gsap.from.mock.calls) {
      expect(call[1]).toMatchObject({ duration: 0.77 });
    }
  });
});

const unstackKit = (units: number) => {
  let complete = () => {};
  const tl = {
    to: vi.fn(() => tl),
    play: vi.fn(),
    duration: vi.fn(() => units),
    timeScale: vi.fn(),
    eventCallback: vi.fn((_: string, fn: () => void) => {
      complete = fn;
    }),
  };
  const gsap = { timeline: vi.fn(() => tl), set: vi.fn() };
  const ScrollTrigger = { create: vi.fn() };
  const kit = { gsap, ScrollTrigger } as unknown as GsapKit;
  type Callback = (self: { kill: () => void }) => void;
  const trigger = () =>
    ScrollTrigger.create.mock.calls[0]?.[0] as Record<string, unknown> & {
      onEnter: Callback;
      onLeave: Callback;
      onEnterBack: Callback;
      onUpdate: Callback;
      onRefresh: () => void;
    };
  return { kit, gsap, tl, trigger, done: () => complete() };
};

/** A list whose top is `top` px down a 1000px window (its start, 85%, is 850px down). */
const listAt = (items: Array<unknown>, top: number | (() => number)) => {
  vi.stubGlobal("window", { innerHeight: 1000 });
  return rootWith(items, typeof top === "number" ? () => top : top);
};

const self = () => ({ kill: vi.fn() });

const sheet = (offsetTop: number, child?: unknown) =>
  ({ offsetTop, querySelector: vi.fn(() => child ?? null) }) as unknown as HTMLElement;

describe("unstackMoment (prototype 10's cascade)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stacks the sheets on the first, 7px apart and 20px back, the rest at 85%, then deals them out in turn", () => {
    const { kit, gsap, tl } = unstackKit(0.98);
    const sheets = [sheet(0), sheet(80), sheet(160)];
    unstackMoment("li")(kit, rootWith(sheets));
    // The first sheet paints over the rest while stacked: depth alone did not order them.
    const layer: { position: string; zIndex: (i: number) => number } = gsap.set.mock.calls[0]?.[1];
    expect(gsap.set.mock.calls[0]?.[0]).toEqual(sheets);
    expect(layer.position).toBe("relative");
    expect([0, 1, 2].map(layer.zIndex)).toEqual([3, 2, 1]);
    const [targets, from] = gsap.set.mock.calls[1] as unknown as [
      Array<unknown>,
      Record<string, unknown>,
    ];
    expect(targets).toEqual(sheets);
    const value = (key: string) => (i: number) => (from[key] as (i: number) => number)(i);
    expect([0, 1, 2].map(value("y"))).toEqual([0, -73, -146]);
    expect([0, 1, 2].map(value("z"))).toEqual([-0, -20, -40]);
    expect([0, 1, 2].map(value("opacity"))).toEqual([1, 0.85, 0.85]);
    expect(from).toMatchObject({ transformPerspective: 1200, transformOrigin: "50% 0%" });
    expect(gsap.timeline).toHaveBeenCalledWith({ paused: true });
    expect(tl.to).toHaveBeenCalledWith(sheets, {
      y: 0,
      z: 0,
      opacity: 1,
      duration: 0.5,
      stagger: 0.12,
      ease: "calmInOut",
    });
  });

  it("plays once when the list's top reaches 85% of the window, never scrubbed", () => {
    const { kit, tl, trigger } = unstackKit(0.98);
    const root = listAt([sheet(0), sheet(80)], 840);
    unstackMoment("li")(kit, root);
    expect(trigger()).toMatchObject({ trigger: root, start: "top 85%" });
    expect(trigger().scrub).toBeUndefined();
    expect(tl.play).not.toHaveBeenCalled();
    const entered = self();
    trigger().onEnter(entered);
    expect(tl.play).toHaveBeenCalledTimes(1);
    expect(entered.kill).toHaveBeenCalledTimes(1);
    trigger().onEnterBack(self());
    expect(tl.play).toHaveBeenCalledTimes(1);
  });

  it("plays when arriving from below the band, and restacks on a refresh only before it plays", () => {
    const { kit, gsap, tl, trigger } = unstackKit(0.98);
    unstackMoment("li")(kit, listAt([sheet(0), sheet(80)], -2000));
    trigger().onRefresh();
    expect(gsap.set).toHaveBeenCalledTimes(4);
    trigger().onLeave(self());
    expect(tl.play).toHaveBeenCalledTimes(1);
    trigger().onRefresh();
    expect(gsap.set).toHaveBeenCalledTimes(4);
  });

  it("waits in the stack when the scroll passes a start measured before a band above grew", () => {
    const { kit, gsap, tl, trigger } = unstackKit(0.98);
    const top = { value: 1300 };
    unstackMoment("li")(
      kit,
      listAt([sheet(0), sheet(80)], () => top.value),
    );
    // Scroll anchoring moved the reader past the old start and end; the list is still below.
    const early = self();
    trigger().onLeave(early);
    expect(tl.play).not.toHaveBeenCalled();
    expect(early.kill).not.toHaveBeenCalled();
    // The refresh measures again and restacks; the reader then reaches the real start.
    trigger().onRefresh();
    expect(gsap.set).toHaveBeenCalledTimes(4);
    top.value = 850;
    trigger().onEnter(self());
    expect(tl.play).toHaveBeenCalledTimes(1);
  });

  it("plays on a scroll inside the band once the list reaches its start, after an early enter", () => {
    const { kit, tl, trigger } = unstackKit(0.98);
    const top = { value: 1000 };
    unstackMoment("li")(
      kit,
      listAt([sheet(0), sheet(80)], () => top.value),
    );
    trigger().onEnter(self());
    trigger().onUpdate(self());
    expect(tl.play).not.toHaveBeenCalled();
    top.value = 849;
    const updated = self();
    trigger().onUpdate(updated);
    expect(tl.play).toHaveBeenCalledTimes(1);
    expect(updated.kill).toHaveBeenCalledTimes(1);
  });

  it("plays when a refresh after an early pass finds the reader already inside the band", () => {
    const { kit, tl, trigger } = unstackKit(0.98);
    unstackMoment("li")(kit, listAt([sheet(0), sheet(80)], 400));
    trigger().onEnterBack(self());
    expect(tl.play).toHaveBeenCalledTimes(1);
  });

  it("plays the whole cascade in the arrive's time (1.54 × 1.6 s), however many sheets", () => {
    const { kit, tl } = unstackKit(0.86);
    unstackMoment("li")(kit, rootWith([sheet(0), sheet(1)]));
    expect(tl.timeScale.mock.calls[0]?.[0]).toBeCloseTo(0.86 / 2.464, 10);
  });

  it("moves each sheet's inner card when asked, and clears everything at rest", () => {
    const { kit, gsap, done } = unstackKit(0.5);
    const cards = ["card a", "card b"];
    unstackMoment("li", ":scope > *")(kit, rootWith([sheet(0, cards[0]), sheet(50, cards[1])]));
    const sheets: unknown = gsap.set.mock.calls[0]?.[0];
    expect(gsap.set.mock.calls[1]?.[0]).toEqual(cards);
    done();
    expect(gsap.set).toHaveBeenCalledWith(cards, {
      clearProps: "transform,transformOrigin,opacity",
    });
    expect(gsap.set).toHaveBeenLastCalledWith(sheets, { clearProps: "position,zIndex" });
  });

  it("does nothing on a list with no sheets", () => {
    const { kit, gsap } = unstackKit(0);
    unstackMoment("li")(kit, rootWith([]));
    expect(gsap.timeline).not.toHaveBeenCalled();
  });
});

describe("setPieceMoment", () => {
  it("builds the sample's moment in a paused timeline, scaled to 2.2 entries, played once when well in view", () => {
    const { kit, tl, ScrollTrigger } = fakeKit();
    const moment = vi.fn(() => []);
    const root = {} as HTMLElement;
    setPieceMoment(moment)(kit, root);
    expect(moment).toHaveBeenCalledWith(kit, tl, root);
    expect(tl.set).toHaveBeenCalledWith({}, {}, MOMENT_END);
    // 2.4 units over 1.54 × 2.2 = 3.388 s.
    expect(tl.timeScale.mock.calls[0]?.[0]).toBeCloseTo(2.4 / 3.388, 10);
    const trigger = ScrollTrigger.create.mock.calls[0]?.[0];
    expect(trigger).toMatchObject({ trigger: root, start: "top 78%", once: true });
    expect(tl.play).not.toHaveBeenCalled();
    trigger.onEnter();
    expect(tl.play).toHaveBeenCalledTimes(1);
  });
});
