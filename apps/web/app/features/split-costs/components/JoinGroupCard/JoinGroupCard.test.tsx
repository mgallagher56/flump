import { SPLIT_JOIN } from "@flump/copy/splitCosts";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import { JoinGroupCard } from "./JoinGroupCard";

vi.mock("react-router", async () => await vi.importActual("react-router"));

const show = (error: string | null = null) => {
  const card = <JoinGroupCard error={error} group="Lisbon" name="Priya" pending={false} />;
  render(<RouterProvider router={createMemoryRouter([{ path: "/", element: card }])} />);
};

describe("JoinGroupCard", () => {
  it("asks about the group and the name, with a way out that joins nothing", () => {
    show();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Join Lisbon as Priya?");
    expect(screen.getByRole("button", { name: "Join group" }).closest("form")?.method).toBe("post");
    expect(screen.getByRole("link", { name: "Not now" }).getAttribute("href")).toBe("/split");
  });

  it("says why the last try was refused", () => {
    show(SPLIT_JOIN.taken);
    expect(screen.getByText(SPLIT_JOIN.taken)).toBeDefined();
    expect(screen.getByRole("link", { name: "Choose another name" })).toBeDefined();
  });
});
