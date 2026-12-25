import { runInNewContext } from "node:vm";
import { OPTIONAL_STORAGE_KEY, SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { InExample } from "~/testUtils/inExample";
import { SideMenu } from "./SideMenu";
import { SIDE_MENU_INIT_SCRIPT } from "./sideMenuRail";

vi.unmock("react-router");
vi.mock("~/hooks/useUserProfile", () => ({
  useUserProfile: () => ({ profile: { enabledPages: [] } }),
}));

const html = document.documentElement;
const collapsed = () => html.hasAttribute("data-side-menu-rail");
/** Runs the head script as the browser does on the next page load. */
const loadPageAgain = () => {
  html.removeAttribute("data-side-menu-rail");
  runInNewContext(SIDE_MENU_INIT_SCRIPT, { document, localStorage });
};

afterEach(() => {
  html.removeAttribute("data-side-menu-rail");
  localStorage.clear();
});

describe("SideMenu", () => {
  it("is open until collapsed, keeps the focus on its one button, and is remembered", async () => {
    render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <SideMenu /> }])} />);
    expect(collapsed()).toBe(false);
    const toggle = screen.getAllByRole("button")[0];
    await userEvent.click(toggle);
    expect(collapsed()).toBe(true);
    expect(document.activeElement).toBe(toggle);
    loadPageAgain();
    expect(collapsed()).toBe(true);

    await userEvent.click(toggle);
    expect(collapsed()).toBe(false);
    loadPageAgain();
    expect(collapsed()).toBe(false);
  });

  it("opens again on the next page where the person turned remembering off", () => {
    localStorage.setItem(SECTION_OPEN_STORAGE_KEY, JSON.stringify({ "app.side-menu": false }));
    localStorage.setItem(OPTIONAL_STORAGE_KEY, "off");
    loadPageAgain();
    expect(collapsed()).toBe(false);
  });

  it("survives a stored value it cannot read", () => {
    localStorage.setItem(SECTION_OPEN_STORAGE_KEY, "{not json");
    loadPageAgain();
    expect(collapsed()).toBe(false);
  });

  it("in an example ends with the way out, and has no Profile, Settings or Sign out", () => {
    render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <SideMenu /> }])} />, {
      wrapper: InExample,
    });
    expect(screen.getByRole("button", { name: "Leave the example" })).toBeDefined();
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toContain("/app/accounts");
    expect(hrefs).not.toContain("/app/profile");
    expect(hrefs).not.toContain("/app/settings");
    expect(document.querySelector("form[action='/logout']")).toBeNull();
  });
});
