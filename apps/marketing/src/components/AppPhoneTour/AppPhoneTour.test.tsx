import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { APP_PHONE_CAPTION } from "../AppPhone/AppPhone";
import { AppPhoneTour, TOUR_SCREENS, TOUR_STEP_MS } from "./AppPhoneTour";

/** The observer the tour made, which the test drives by hand. */
let report: ((isIntersecting: boolean) => void) | undefined;
const disconnect = vi.fn();

class FakeIntersectionObserver {
  constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
    report = (isIntersecting) => {
      act(() => {
        callback([{ isIntersecting }]);
      });
    };
  }
  observe = vi.fn();
  disconnect = disconnect;
}

const shown = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("[data-tour-screen][data-current]")).map((el) =>
    el.getAttribute("data-tour-screen"),
  );
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

/** Presses a choice as a pointer does. */
const pick = (name: string) => {
  const radio = screen.getByRole("radio", { name });
  fireEvent.pointerDown(radio);
  fireEvent.click(radio);
};

beforeEach(() => {
  vi.useFakeTimers();
  disconnect.mockClear();
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-motion");
});

describe("AppPhoneTour", () => {
  it("shows Home in the server's page, with the other screens hidden from a reader", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(<AppPhoneTour />);
    expect(shown(host)).toEqual(["home"]);
    expect(host.querySelectorAll("[data-tour-screen][aria-hidden=true]")).toHaveLength(2);
    expect(host.textContent).toContain(APP_PHONE_CAPTION);
  });

  it("goes round once while in view, then rests on Home", () => {
    const { container } = render(<AppPhoneTour />);
    wait(TOUR_STEP_MS * 2);
    expect(shown(container)).toEqual(["home"]);
    report?.(true);
    wait(TOUR_STEP_MS);
    expect(shown(container)).toEqual(["budget"]);
    wait(TOUR_STEP_MS);
    expect(shown(container)).toEqual(["check-in"]);
    wait(TOUR_STEP_MS);
    expect(shown(container)).toEqual(["home"]);
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["home"]);
    expect(screen.getByRole("button", { name: "Play the screens" })).toBeDefined();
  });

  it("waits while it is scrolled away", () => {
    const { container } = render(<AppPhoneTour />);
    report?.(true);
    wait(TOUR_STEP_MS);
    report?.(false);
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["budget"]);
  });

  it("pauses on the screen it has reached, and plays on from there", () => {
    const { container } = render(<AppPhoneTour />);
    report?.(true);
    wait(TOUR_STEP_MS);
    fireEvent.click(screen.getByRole("button", { name: "Pause the screens" }));
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["budget"]);
    fireEvent.click(screen.getByRole("button", { name: "Play the screens" }));
    wait(TOUR_STEP_MS);
    expect(shown(container)).toEqual(["check-in"]);
  });

  it("stops on a screen the visitor picks", () => {
    const { container } = render(<AppPhoneTour />);
    report?.(true);
    pick("Check-in");
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["check-in"]);
    expect(screen.getByRole("button", { name: "Play the screens" })).toBeDefined();
  });

  it("stops on Home when the visitor presses Home while it is showing", () => {
    const { container } = render(<AppPhoneTour />);
    report?.(true);
    pick("Home");
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["home"]);
  });

  it("waits while the tab is in the background", () => {
    const { container } = render(<AppPhoneTour />);
    report?.(true);
    const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["home"]);
    state.mockRestore();
    fireEvent(document, new Event("visibilitychange"));
    wait(TOUR_STEP_MS);
    expect(shown(container)).toEqual(["budget"]);
  });

  it("never plays by itself once motion is reduced, and still shows a picked screen", () => {
    document.documentElement.setAttribute("data-motion", "reduce");
    const { container } = render(<AppPhoneTour />);
    report?.(true);
    wait(TOUR_STEP_MS * 3);
    expect(shown(container)).toEqual(["home"]);
    pick("Budget");
    expect(shown(container)).toEqual(["budget"]);
  });

  it("describes each screen, and says its figures are an example", () => {
    const { container } = render(<AppPhoneTour />);
    for (const { key, shot } of TOUR_SCREENS) {
      expect(shot.alt).toMatch(/example figures/);
      const images = Array.from(container.querySelectorAll(`[data-tour-screen=${key}] img`));
      expect(images.map((img) => img.getAttribute("alt"))).toEqual([shot.alt, shot.alt]);
      expect(images.map((img) => img.getAttribute("src"))).toEqual([
        expect.stringContaining(`${key}-light`),
        expect.stringContaining(`${key}-dark`),
      ]);
    }
  });

  it("stops watching the page when it goes", () => {
    render(<AppPhoneTour />).unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
