import { act, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { HomeJourney } from "./HomeJourney";

const loaders = vi.hoisted(() => ({ scene: vi.fn(), gsap: vi.fn(), painted: vi.fn() }));
vi.mock("../../motion/journey/loadJourneyScene", () => ({ loadJourneyScene: loaders.scene }));
vi.mock("../../motion/loadGsapKit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../motion/loadGsapKit")>()),
  loadGsapKit: loaders.gsap,
  afterFirstPaint: loaders.painted,
}));

const page = (
  <MemoryRouter>
    <HomeJourney />
  </MemoryRouter>
);

// The order money moves (feature review, 9 Dec 2026): pay, budget, debt, savings, accounts.
const TITLES = [
  "Income and take-home pay",
  "Budget and breathing room",
  "Debt and borrowing",
  "Savings and retirement",
  "Accounts and net worth",
  "Where you stand, on one page",
];

/** Parses server HTML the way a browser with JavaScript off would show it. */
const serverDom = () => {
  const host = document.createElement("div");
  host.innerHTML = renderToString(page);
  return host;
};

class OnScreenObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  disconnect() {}
  unobserve() {}
}

const setReducedMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", OnScreenObserver);
  // GSAP never resolves here, so no moment is set up; the journey's own live switch is tested.
  loaders.gsap.mockReturnValue(new Promise(() => {}));
  loaders.painted.mockReturnValue(Promise.resolve());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("HomeJourney", () => {
  it("is, without JavaScript, a plain list of the six stops in reading order with every stop's text and sample", () => {
    const host = serverDom();
    const journey = host.querySelector("#journey");
    expect(journey?.getAttribute("data-live")).toBe("off");
    expect(journey?.querySelector("h2")?.textContent).toBe(
      "From ballpark figures to one clear picture",
    );
    const stops = Array.from(host.querySelectorAll("section[data-journey-stop]"));
    expect(stops.map((el) => el.getAttribute("data-stop-key"))).toEqual([
      "pay",
      "budget",
      "debt-and-borrowing",
      "savings-and-pension",
      "accounts",
      "picture",
    ]);
    expect(stops.map((el) => el.querySelector("h2")?.textContent)).toEqual(TITLES);
    expect(
      stops.map((el) => el.querySelector("[data-sample]")?.getAttribute("data-sample")),
    ).toEqual(["pay", "budget", "debt", "savings", "accounts", "picture"]);
    // Finished and still: no inline style at all in the server render.
    expect(host.innerHTML).not.toMatch(/style="/);
  });

  it("marks each stop for the page's stop control, labelled by its heading", () => {
    const host = serverDom();
    const stops = Array.from(host.querySelectorAll("[data-home-section]"));
    expect(stops.map((el) => el.getAttribute("data-home-section-name"))).toEqual([
      "Income",
      "Budget",
      "Debt",
      "Savings",
      "Accounts",
      "The picture",
    ]);
    for (const stop of stops) {
      const label = stop.getAttribute("aria-labelledby");
      expect(stop.querySelector(`h2#${label}`)).not.toBeNull();
      expect(stop.id).toMatch(/^journey-stop-/);
    }
  });

  it("counts the stops as 'N of 6' and ends on the page's call to action", () => {
    const host = serverDom();
    const kickers = Array.from(host.querySelectorAll("[data-stop-kicker]"));
    expect(kickers.map((p) => p.textContent)).toEqual([
      "1 of 6",
      "2 of 6",
      "3 of 6",
      "4 of 6",
      "5 of 6",
      "6 of 6",
    ]);
    const links = Array.from(host.querySelectorAll('[data-stop-key="picture"] a'));
    expect(links.map((a) => a.textContent)).toEqual(["Interactive preview"]);
    expect(links[0]?.getAttribute("href")).toBe("/preview");
  });

  it("shows the path through the five areas as a numbered list, then the picture they make", () => {
    const host = serverDom();
    const path = host.querySelector("[data-journey-path]");
    expect(path?.tagName).toBe("OL");
    expect(path?.getAttribute("aria-label")).toBe("The five areas, in order");
    expect(Array.from(path?.querySelectorAll("li") ?? [], (li) => li.textContent)).toEqual([
      "Your income",
      "What goes out each month",
      "What you owe",
      "What you put by",
      "Everything you have",
    ]);
    // Each arrow is decoration; the stylesheet hides the last one and every one below 64rem.
    expect(path?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(5);
    const intro = host.querySelector("[data-journey-intro]");
    expect(Array.from(intro?.querySelectorAll("p") ?? [], (p) => p.textContent)).toEqual([
      "Five areas, one at a time, in the order money moves.",
      "Then the picture they make.",
    ]);
    expect(path?.nextElementSibling?.textContent).toBe("Then the picture they make.");
  });

  it("puts the scene in an aria-hidden stage, still in the server render, with the pause control in the intro", () => {
    const host = serverDom();
    const stage = host.querySelector('[data-testid="journey-stage"]');
    expect(stage?.getAttribute("aria-hidden")).toBe("true");
    expect(stage?.getAttribute("data-scene")).toBe("still");
    expect(stage?.querySelector("canvas")).toBeNull();
    expect(
      Array.from(stage?.querySelectorAll("[data-glass-orb]") ?? []).map((orb) =>
        orb.getAttribute("data-orb-tone"),
      ),
    ).toEqual(["sky", "violet", "teal", "rose"]);
    // No motion control of its own: the header's "Reduce motion" is the one control (MK14).
    expect(host.querySelector("[data-journey-intro] button")).toBeNull();
    expect(
      host.querySelector("[data-journey-scrim]")?.closest("[aria-hidden=true]"),
    ).not.toBeNull();
  });

  it("never loads three.js or GSAP under reduced motion, and shows the complete still list", async () => {
    setReducedMotion(true);
    render(page);
    await act(async () => {});
    expect(loaders.scene).not.toHaveBeenCalled();
    expect(loaders.gsap).not.toHaveBeenCalled();
    const journey = screen.getByTestId("home-journey");
    expect(journey.getAttribute("data-live")).toBe("off");
    expect(screen.getByTestId("journey-stage").getAttribute("data-scene")).toBe("still");
    expect(screen.getByTestId("journey-stage").getAttribute("data-still-reason")).toBe(
      "reduced-motion",
    );
    expect(
      within(journey)
        .getAllByRole("heading", { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(["From ballpark figures to one clear picture", ...TITLES]);
  });

  it("never asks for GSAP when reduced motion arrives before first paint", async () => {
    setReducedMotion(false);
    // No band comes on screen, so only the journey's own live switch could ask for GSAP.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    loaders.gsap.mockClear();
    let paint: () => void = () => {};
    loaders.painted.mockReturnValue(
      new Promise<void>((resolve) => {
        paint = resolve;
      }),
    );
    const { rerender } = render(page);
    expect(loaders.painted).toHaveBeenCalled();
    // The visitor's reduced motion is read after the first render (hydration reads the server's).
    setReducedMotion(true);
    rerender(<div key="reset">{page}</div>);
    await act(async () => {
      paint();
    });
    expect(loaders.gsap).not.toHaveBeenCalled();
  });

  it("goes live once GSAP has loaded with motion allowed", async () => {
    setReducedMotion(false);
    let loaded: (value: unknown) => void = () => {};
    loaders.gsap.mockReturnValue(
      new Promise((resolve) => {
        loaded = resolve;
      }),
    );
    render(page);
    const journey = screen.getByTestId("home-journey");
    expect(journey.getAttribute("data-live")).toBe("off");
    // A kit that sets nothing up: the stops' moments may be queued before this test unmounts, and an
    // empty object made a queued set-up throw on `kit.gsap` after the test had passed (an
    // unhandled error that failed the run now and then).
    const kit = {
      gsap: { context: () => ({ revert: () => {} }) },
      ScrollTrigger: { refresh: () => {} },
    };
    await act(async () => {
      loaded(kit);
    });
    expect(journey.getAttribute("data-live")).toBe("on");
  });

  it("reads ?stops=scroll after mount, keeping the server HTML on the default pinned stops", () => {
    expect(serverDom().querySelector("[data-journey]")?.getAttribute("data-stops")).toBe("pinned");
    window.history.replaceState(null, "", "/?utm=x&stops=scroll");
    const { unmount } = render(page);
    expect(screen.getByTestId("home-journey").getAttribute("data-stops")).toBe("scroll");
    unmount();
    for (const search of ["/", "/?stops=SCROLL", "/?stops=pinned"]) {
      window.history.replaceState(null, "", search);
      const view = render(page);
      expect(screen.getByTestId("home-journey").getAttribute("data-stops")).toBe("pinned");
      view.unmount();
    }
    window.history.replaceState(null, "", "/");
  });
});
