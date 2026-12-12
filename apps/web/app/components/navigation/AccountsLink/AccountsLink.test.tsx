import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import AccountsLink from "./AccountsLink";

// The shared setup swaps NavLink for a stub that is never active; the current-page mark is the
// behaviour under test, so this file uses the real router.
vi.unmock("react-router");

const renderAt = (path: string) =>
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "*", element: <AccountsLink /> }], {
        initialEntries: [path],
      })}
    />,
  );

describe("AccountsLink", () => {
  it("links to the accounts page by name", () => {
    renderAt("/app/budget");
    const link = screen.getByRole("link", { name: "Accounts" });
    expect(link.getAttribute("href")).toBe("/app/accounts");
    expect(link.getAttribute("aria-current")).toBeNull();
  });

  it.each(["/app/accounts", "/app/accounts/history", "/app/accounts/abc"])(
    "is the current page on %s",
    (path) => {
      renderAt(path);
      expect(screen.getByRole("link", { name: "Accounts" }).getAttribute("aria-current")).toBe(
        "page",
      );
    },
  );

  it("is not the current page on Home", () => {
    renderAt("/");
    expect(screen.getByRole("link", { name: "Accounts" }).getAttribute("aria-current")).toBeNull();
  });
});
