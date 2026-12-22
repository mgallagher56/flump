import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createMemoryRouter, Outlet, RouterProvider, useMatches } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PageTransition } from "./PageTransition";
import {
  PAGE_ARRIVE,
  PAGE_FIGURE,
  PAGE_LEAVE,
  pageTransitionGlobalCss,
} from "./PageTransition.styles";

const transition = vi.hoisted(() => vi.fn());
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ViewTransition: ({ children, ...props }: { children: ReactNode }) => {
    transition(props);
    return children;
  },
}));

const Root = () => (
  <PageTransition page={useMatches().at(-1)?.id}>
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

  it("fades one page into the next, and not with reduced motion", () => {
    open("/savings");
    expect(transition).toHaveBeenLastCalledWith(
      expect.objectContaining({ enter: PAGE_ARRIVE, exit: PAGE_LEAVE, default: "none" }),
    );
    document.documentElement.setAttribute("data-motion", "reduce");
    open("/savings");
    expect(transition).toHaveBeenLastCalledWith(
      expect.objectContaining({ enter: "none", exit: "none" }),
    );
  });

  it("keeps the bars, the add button and toasts over the page and a carried figure", () => {
    expect(pageTransitionGlobalCss["::view-transition-group(.page-bar)"].zIndex).toBe("2");
    expect(pageTransitionGlobalCss[`::view-transition-group(.${PAGE_FIGURE})`]?.zIndex).toBe("1");
    expect(pageTransitionGlobalCss["::view-transition-new(.page-bar)"].animation).toBe("none");
    expect(pageTransitionGlobalCss["::view-transition"].pointerEvents).toBe("none");
  });
});
