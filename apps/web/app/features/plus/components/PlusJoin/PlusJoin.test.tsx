import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { PlusJoin } from "./PlusJoin";
import type { PlusJoinProps } from "./PlusJoin";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (props: Partial<PlusJoinProps> = {}) => {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <PlusJoin hasOwnPlus={false} linkMark="abc" joining={false} outcome="ready" {...props} />
      ),
    },
  ]);
  render(<RouterProvider router={router} />);
};

describe("<PlusJoin />", () => {
  it("says what they get, what is private and when it stops, before the button", () => {
    show();
    expect(screen.getByText(/you pay nothing/)).toBeDefined();
    expect(screen.getByText(/Neither of you sees the other's account/)).toBeDefined();
    expect(screen.getByText(/you keep it for 14 days/)).toBeDefined();
    expect(screen.queryByText(/Flump Plus of your own/)).toBeNull();
    expect(screen.getByRole("button", { name: "Get Flump Plus" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("tells somebody with their own Plus that joining does not cancel it", () => {
    show({ hasOwnPlus: true });
    expect(screen.getByText(/Joining does not cancel it/)).toBeDefined();
  });

  it("holds the button while joining", () => {
    show({ joining: true });
    expect(screen.getByRole("button", { name: "Joining…" })).toHaveProperty("disabled", true);
  });

  it.each([
    ["unusable", "This link cannot be used"],
    ["already", "Somebody already pays for you"],
    ["busy", "We could not check this link"],
  ] as const)("%s has no button to accept", (outcome, title) => {
    show({ outcome });
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
