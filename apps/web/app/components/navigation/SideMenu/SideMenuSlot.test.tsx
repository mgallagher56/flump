import { render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vite-plus/test";

vi.mock("./SideMenu", () => ({ SideMenu: () => <nav aria-label="Main menu" /> }));

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = "";
});

it("shows the menu in the first render once its code is in", async () => {
  const { loadSideMenu } = await import("./sideMenuCode");
  await loadSideMenu();
  const { SideMenuSlot } = await import("./SideMenuSlot");
  render(<SideMenuSlot />);
  expect(screen.getByRole("navigation", { name: "Main menu" })).toBeTruthy();
});

it("holds the menu's place while it loads the code itself", async () => {
  const { SideMenuSlot } = await import("./SideMenuSlot");
  render(<SideMenuSlot />);
  expect(document.querySelector("[data-side-menu]")?.childElementCount).toBe(0);
  await waitFor(() => expect(document.querySelector("[data-side-menu]")).toBeNull());
  expect(screen.getByRole("navigation", { name: "Main menu" })).toBeTruthy();
});

it("keeps the server's menu, whose links still work, when its code cannot be fetched", async () => {
  vi.doMock("./sideMenuCode", () => ({
    loadedSideMenu: () => undefined,
    loadSideMenu: async () => await Promise.reject(new Error("offline")),
  }));
  const { SideMenuSlot } = await import("./SideMenuSlot");
  const root = document.createElement("div");
  root.innerHTML = renderToString(<SideMenuSlot />).replace("></nav>", '><a href="/x">X</a></nav>');
  document.body.append(root);
  const onRecoverableError = vi.fn();
  render(<SideMenuSlot />, { container: root, hydrate: true, onRecoverableError });
  await Promise.resolve();
  expect(screen.getByRole("link", { name: "X" })).toBeTruthy();
  expect(onRecoverableError).not.toHaveBeenCalled();
  vi.doUnmock("./sideMenuCode");
});

it("is collapsed again on a page drawn afresh, where it was left collapsed", async () => {
  localStorage.setItem("flump.section-open", JSON.stringify({ "app.side-menu": false }));
  const { SideMenuSlot } = await import("./SideMenuSlot");
  render(<SideMenuSlot />);
  expect(document.documentElement.hasAttribute("data-side-menu-rail")).toBe(true);
  localStorage.clear();
  document.documentElement.removeAttribute("data-side-menu-rail");
});

it.each([
  { page: "with the menu", html: '<nav data-side-menu=""></nav>', loads: true },
  { page: "without it", html: "", loads: false },
])("fetches the code before hydration on a page $page: $loads", async ({ html, loads }) => {
  document.body.innerHTML = html;
  const { loadedSideMenu } = await import("./sideMenuCode");
  const { hydrationHolds } = await import("~/utils/holdHydration");
  await hydrationHolds();
  expect(loadedSideMenu() !== undefined).toBe(loads);
});
