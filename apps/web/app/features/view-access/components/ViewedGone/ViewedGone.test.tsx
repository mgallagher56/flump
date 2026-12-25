import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { ViewedGone } from "./ViewedGone";

vi.mock("react-router", async () => await vi.importActual("react-router"));

describe("<ViewedGone />", () => {
  it("says they can no longer look, and never why", () => {
    const { container } = render(
      <RouterProvider router={createMemoryRouter([{ path: "/", element: <ViewedGone /> }])} />,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "You can no longer look at this",
    );
    expect(container.textContent).not.toMatch(/ended|stopped|expired|removed/i);
    expect(
      screen.getByRole("link", { name: "Everyone who shares with you" }).getAttribute("href"),
    ).toBe("/view");
  });
});
