import { render, screen } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { PageTransition } from "./PageTransition";
import {
  PAGE_ARRIVE,
  PAGE_FIGURE,
  PAGE_LEAVE,
  pageTransitionGlobalCss,
} from "./PageTransition.styles";

const Root = () => (
  <PageTransition>
    <Outlet />
  </PageTransition>
);

const Account = () => <input aria-label="Note" />;

const open = (path: string) => {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <Root />,
        children: [
          { path: "savings", element: <h1>Your savings</h1> },
          { path: "accounts/:id", element: <Account /> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

afterEach(() => document.documentElement.removeAttribute("data-motion"));

describe("PageTransition", () => {
  it("draws the page it is given, and the next one after a link", async () => {
    const router = open("/savings");
    expect(screen.getByRole("heading", { name: "Your savings" })).toBeDefined();
    await router.navigate("/accounts/1");
    expect(await screen.findByLabelText("Note")).toBeDefined();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("keeps the page in place when only its address changes", async () => {
    const router = open("/accounts/1");
    const field = screen.getByLabelText("Note");
    await router.navigate("/accounts/2?month=2026-11");
    expect(await screen.findByLabelText("Note")).toBe(field);
  });

  it("fades over base, keeps the top bar still and lets a tap through", () => {
    const base = { animationDuration: "token(durations.base)" };
    expect(pageTransitionGlobalCss).toMatchObject({
      [`::view-transition-old(.${PAGE_LEAVE})`]: base,
      [`::view-transition-new(.${PAGE_ARRIVE})`]: base,
      [`::view-transition-group(.${PAGE_FIGURE})`]: base,
      "::view-transition-new(top-bar)": { animation: "none" },
      "::view-transition": { pointerEvents: "none" },
    });
  });
});
