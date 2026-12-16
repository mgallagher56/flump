import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";
import AccountsLink from "./AccountsLink";

// The shared setup swaps NavLink for a stub that is never active; the current-page mark is the
// behaviour under test, so this file uses the real router.
vi.unmock("react-router");
// The shared i18n mock returns the key, so the link reads "accounts" here ("Accounts" in the app).

const renderAt = (path: string, comingSoon = false) =>
  render(
    <RouterProvider
      router={createMemoryRouter(
        [{ path: "*", element: <AccountsLink comingSoon={comingSoon} /> }],
        {
          initialEntries: [path],
        },
      )}
    />,
  );

describe("AccountsLink", () => {
  it("links to the accounts page by name", () => {
    renderAt("/app/budget");
    const link = screen.getByRole("link", { name: "accounts" });
    expect(link.getAttribute("href")).toBe("/app/accounts");
    expect(link.getAttribute("aria-current")).toBeNull();
  });

  it.each(["/app/accounts", "/app/accounts/history", "/app/accounts/abc"])(
    "is the current page on %s",
    (path) => {
      renderAt(path);
      expect(screen.getByRole("link", { name: "accounts" }).getAttribute("aria-current")).toBe(
        "page",
      );
    },
  );

  it("is not the current page on Home", () => {
    renderAt("/");
    expect(screen.getByRole("link", { name: "accounts" }).getAttribute("aria-current")).toBeNull();
  });

  it("carries the Coming soon tag while Accounts is not open, still linking to its page", () => {
    renderAt("/", true);
    const link = screen.getByTestId("header-accounts-link");
    expect(link.textContent).toMatch(/^accounts.+/);
    expect(link.getAttribute("href")).toBe("/app/accounts");
  });
});
