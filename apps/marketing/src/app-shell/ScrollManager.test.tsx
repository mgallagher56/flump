import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, NavigationType, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { applyScroll, positionKey, SCROLL_STORAGE_KEY, ScrollManager } from "./ScrollManager";

/** The HTML element a query found, or a clear failure when it found none. */
function htmlElement(found: EventTarget | null | undefined): HTMLElement {
  if (!(found instanceof HTMLElement)) {
    throw new Error("Expected an HTML element");
  }
  return found;
}

let scrollTo: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("applyScroll", () => {
  it("opens a new page at the top and moves focus to its main content", () => {
    document.body.innerHTML = '<main id="main" tabindex="-1"></main>';
    applyScroll({ key: "b", pathname: "/", search: "", hash: "" }, NavigationType.Push, { a: 900 });
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.activeElement?.id).toBe("main");
  });

  it("returns to the saved position on back or forward", () => {
    applyScroll({ key: "a", pathname: "/", search: "", hash: "" }, NavigationType.Pop, { a: 900 });
    expect(scrollTo).toHaveBeenCalledWith(0, 900);
  });

  it("goes to the top on back to an entry it never saw, without moving focus", () => {
    document.body.innerHTML =
      '<button type="button">Back</button><main id="main" tabindex="-1"></main>';
    const back = document.querySelector("button");
    back?.focus();
    applyScroll({ key: "unknown", pathname: "/", search: "", hash: "" }, NavigationType.Pop, {});
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(document.activeElement).toBe(back);
  });

  it("scrolls a link's anchor into view instead of going to the top", () => {
    document.body.innerHTML = '<section id="beta"></section>';
    const target = htmlElement(document.getElementById("beta"));
    target.scrollIntoView = vi.fn();
    applyScroll({ key: "c", pathname: "/", search: "", hash: "#beta" }, NavigationType.Push, {});
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("glides to an anchor on the page already open and moves focus there", () => {
    document.body.innerHTML = '<a href="#beta">Beta</a><section id="beta"></section>';
    const target = htmlElement(document.getElementById("beta"));
    target.scrollIntoView = vi.fn();
    applyScroll(
      { key: "d", pathname: "/", search: "", hash: "#beta" },
      NavigationType.Push,
      {},
      true,
    );
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
    expect(target.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(target);
  });

  it("goes to an anchor on the same page at once under Reduce motion", () => {
    document.documentElement.dataset.motion = "reduce";
    document.body.innerHTML = '<section id="beta"></section>';
    const target = htmlElement(document.getElementById("beta"));
    target.scrollIntoView = vi.fn();
    try {
      applyScroll(
        { key: "d", pathname: "/", search: "", hash: "#beta" },
        NavigationType.Push,
        {},
        true,
      );
    } finally {
      delete document.documentElement.dataset.motion;
    }
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(document.activeElement).toBe(target);
  });

  it("keeps focus where it is when back or forward lands on an anchor", () => {
    document.body.innerHTML = '<button type="button">Back</button><section id="beta"></section>';
    const back = document.querySelector("button");
    back?.focus();
    const target = htmlElement(document.getElementById("beta"));
    target.scrollIntoView = vi.fn();
    applyScroll(
      { key: "d", pathname: "/", search: "", hash: "#beta" },
      NavigationType.Pop,
      {},
      true,
    );
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(document.activeElement).toBe(back);
  });

  it("goes to the top when the anchor is not on the page", () => {
    applyScroll({ key: "c", pathname: "/", search: "", hash: "#missing" }, NavigationType.Push, {});
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

function Nav() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate("/pricing")}>
        Pricing
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </>
  );
}

describe("ScrollManager", () => {
  it("leaves a first load with nothing saved to the browser, then resets on a link and restores on back", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ScrollManager />
        <Nav />
        <Routes>
          <Route path="/" element={<main id="main" tabIndex={-1} />} />
          <Route path="/pricing" element={<main id="main" tabIndex={-1} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(scrollTo).not.toHaveBeenCalled();
    expect(window.history.scrollRestoration).toBe("manual");

    // The reader scrolls the home page to 1,200 before following the link.
    Object.defineProperty(window, "scrollY", { configurable: true, value: 1200 });
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    });
    expect(JSON.parse(window.sessionStorage.getItem(SCROLL_STORAGE_KEY) ?? "{}")).toEqual({
      "default:/": 1200,
    });

    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
    await act(async () => screen.getByRole("button", { name: "Pricing" }).click());
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

    await act(async () => screen.getByRole("button", { name: "Back" }).click());
    expect(scrollTo).toHaveBeenLastCalledWith(0, 1200);
  });

  it("returns to the saved position when the page is reloaded", () => {
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([
      { type: "reload" } as PerformanceNavigationTiming,
    ]);
    window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify({ "default:/": 640 }));
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ScrollManager />
      </MemoryRouter>,
    );
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
  });

  it("leaves a fresh visit at the top, even with an offset saved for the same entry", () => {
    // The owner's report: a page loaded fresh opened at an offset saved for another visit.
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([
      { type: "navigate" } as PerformanceNavigationTiming,
    ]);
    window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify({ "default:/": 640 }));
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ScrollManager />
      </MemoryRouter>,
    );
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("positionKey", () => {
  it("tells apart entries a full load or a native # jump gives the same key", () => {
    expect(positionKey({ key: "default", pathname: "/", search: "", hash: "" })).toBe("default:/");
    expect(positionKey({ key: "default", pathname: "/pricing", search: "", hash: "#main" })).toBe(
      "default:/pricing#main",
    );
    expect(positionKey({ key: "abc123", pathname: "/pricing", search: "", hash: "" })).toBe(
      "abc123",
    );
  });

  it("an anchor wins over a saved offset on back or forward", () => {
    document.body.innerHTML = '<section id="main"></section>';
    const target = htmlElement(document.getElementById("main"));
    target.scrollIntoView = vi.fn();
    applyScroll(
      { key: "default", pathname: "/pricing", search: "", hash: "#main" },
      NavigationType.Pop,
      { "default:/pricing#main": 900 },
    );
    expect(target.scrollIntoView).toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
