import { act, render } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useScrollPlaces } from "./useScrollPlaces";

const scrollTo = vi.fn();
let scrollY = 0;

function Shell() {
  useScrollPlaces();
  return <Outlet />;
}

function renderApp() {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <Shell />,
        children: [
          { index: true, element: <p>Home</p> },
          { path: "budget", element: <p id="bills">Budget</p> },
        ],
      },
    ],
    { hydrationData: { loaderData: {} } },
  );
  return { router, ...render(<RouterProvider router={router} />) };
}

describe("useScrollPlaces", () => {
  beforeEach(() => {
    scrollY = 0;
    scrollTo.mockClear();
    vi.stubGlobal("scrollTo", scrollTo);
    Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
    window.sessionStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "scrollY");
  });

  it("opens a new page at the top, returns to the place on Back, and stores nothing", async () => {
    const { router } = renderApp();
    expect(scrollTo).not.toHaveBeenCalled();
    scrollY = 900;
    await act(() => router.navigate("/budget"));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    scrollY = 0;
    await act(() => router.navigate(-1));
    expect(scrollTo).toHaveBeenLastCalledWith(0, 900);
    window.dispatchEvent(new Event("pagehide"));
    expect(window.sessionStorage.length).toBe(0);
  });

  it("goes to an anchor rather than the top", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { router } = renderApp();
    await act(() => router.navigate("/budget#bills"));
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("keeps the place when a navigation asks not to reset it", async () => {
    const { router } = renderApp();
    await act(() => router.navigate("/budget", { preventScrollReset: true }));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("leaves a page load to the browser", () => {
    const { unmount } = renderApp();
    expect(window.history.scrollRestoration).toBe("manual");
    window.dispatchEvent(new Event("pagehide"));
    expect(window.history.scrollRestoration).toBe("auto");
    window.dispatchEvent(new Event("pageshow"));
    expect(window.history.scrollRestoration).toBe("manual");
    unmount();
    expect(window.history.scrollRestoration).toBe("auto");
  });
});
