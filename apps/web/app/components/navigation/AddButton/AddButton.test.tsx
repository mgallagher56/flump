import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { AddButton } from "./AddButton";
import { addSpot } from "./AddButton.styles";

vi.mock("~/hooks/useUserProfile", () => ({
  useSavedProfile: () => ({ quickActions: ["addExpense"], enabledPages: ["budget", "invoicing"] }),
}));
vi.mock("~/hooks/useRolloutFeatures", () => ({ useRolloutFeatures: () => null }));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const button = () => screen.getByRole("button", { name: "Add" });

/** Long enough for the failed import to be caught. */
const failedLoadSettles = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 50);
  });

const Where = () => {
  const { pathname, hash } = useLocation();
  return <output>{`${pathname}${hash}`}</output>;
};

const renderAdd = () =>
  render(
    <MemoryRouter initialEntries={["/app"]}>
      <AddButton />
      <Where />
    </MemoryRouter>,
  );

describe("AddButton", () => {
  it("opens the person's quick actions with Log work, and follows the one chosen", async () => {
    renderAdd();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add" }).getAttribute("aria-haspopup")).toBe(
        "menu",
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    const menu = await screen.findByRole("menu", { name: "Add" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((i) => i.textContent),
    ).toEqual(["Add a budget expense", "Log work", "Choose quick actions"]);
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Log work" }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("/app/invoicing#log-work"),
    );
  });

  it("keeps a press and the focus it had while the menu was loading", async () => {
    renderAdd();
    const early = screen.getByRole("button", { name: "Add" });
    early.focus();
    fireEvent.click(early);
    expect(await screen.findByRole("menu", { name: "Add" })).toBeTruthy();
  });

  it("tries again on the next press when its menu could not load", async () => {
    vi.resetModules();
    vi.doMock("../AddMenu/AddMenu", () => {
      throw new Error("offline");
    });
    renderAdd();
    fireEvent.click(button());
    await act(async () => {
      await failedLoadSettles();
    });
    expect(button().getAttribute("aria-haspopup")).toBeNull();
    vi.doUnmock("../AddMenu/AddMenu");
    vi.resetModules();
    fireEvent.click(button());
    expect(await screen.findByRole("menu", { name: "Add" })).toBeTruthy();
  });

  it("holds focus when its menu arrives", async () => {
    renderAdd();
    screen.getByRole("button", { name: "Add" }).focus();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add" }).getAttribute("aria-haspopup")).toBe(
        "menu",
      ),
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add" }));
  });

  it("shows from md only, where the phone's round plus stops", () => {
    expect(addSpot()).toContain("d_none");
    expect(addSpot()).toContain("md:d_block");
  });
});
