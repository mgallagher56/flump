import { fakeUmamiTracker } from "@repo/ui/testing";
import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { startVisitCounting } from "~/services/analytics";
import { useCountPageViews } from "./useCountPageViews";

const ACCOUNT = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
const BASE = {
  website: "w",
  hostname: "localhost",
  url: "http://localhost/",
  title: "Barclays ISA | Flump",
  referrer: "https://search.example/results?q=my+salary",
};

function Counted() {
  useCountPageViews();
  return null;
}

const routerAt = (path: string) =>
  createMemoryRouter([{ path: "*", element: <Counted /> }], { initialEntries: [path] });

const setGpc = (on: boolean) =>
  Object.defineProperty(navigator, "globalPrivacyControl", { value: on, configurable: true });

describe("useCountPageViews", () => {
  beforeEach(() => startVisitCounting());
  afterEach(() => {
    Reflect.deleteProperty(window, "umami");
    Reflect.deleteProperty(window, "flumpUmamiBeforeSend");
    Reflect.deleteProperty(navigator, "globalPrivacyControl");
  });

  it("sends the first view and each move to another path through the hook: ids masked, title blank", async () => {
    const { sent } = fakeUmamiTracker(window, BASE);
    const router = routerAt(`/app/accounts/${ACCOUNT}`);
    render(<RouterProvider router={router} />);
    await act(() => router.navigate("/app/accounts?tab=2"));
    await act(() => router.navigate("/app/accounts#top"));
    await act(() => router.navigate("/app/imports/17/review"));
    expect(sent.map(({ url, title, referrer }) => ({ url, title, referrer }))).toEqual([
      {
        url: `${window.location.origin}/app/accounts/:id`,
        title: "",
        referrer: "https://search.example/",
      },
      { url: `${window.location.origin}/app/accounts`, title: "", referrer: "" },
      { url: `${window.location.origin}/app/imports/:id/review`, title: "", referrer: "" },
    ]);
  });

  it("sends nothing under Global Privacy Control", async () => {
    setGpc(true);
    const { sent } = fakeUmamiTracker(window, BASE);
    const router = routerAt("/app");
    render(<RouterProvider router={router} />);
    await act(() => router.navigate("/app/budget"));
    expect(sent).toEqual([]);
  });

  it("does nothing when the tracker is not on the page", () => {
    expect(() => render(<RouterProvider router={routerAt("/app")} />)).not.toThrow();
  });
});
