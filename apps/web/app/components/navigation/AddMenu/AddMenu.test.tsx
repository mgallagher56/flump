import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { ADD_BUTTON_ID } from "../AddButton/addButtonId";
import { AddMenu } from "./AddMenu";

const profile = vi.hoisted(() => ({
  current: { quickActions: ["addDebt"], enabledPages: ["debt"] },
}));
vi.mock("~/hooks/useUserProfile", () => ({ useSavedProfile: () => profile.current }));
vi.mock("~/hooks/useRolloutFeatures", () => ({ useRolloutFeatures: () => null }));

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const renderMenu = (props: { initiallyOpen?: boolean; initiallyFocused?: boolean }) =>
  render(
    <MemoryRouter>
      <AddMenu
        {...props}
        trigger={
          <button id={ADD_BUTTON_ID} type="button">
            Add
          </button>
        }
      />
    </MemoryRouter>,
  );

describe("AddMenu", () => {
  it("opens at once when asked, without Log work for someone who has invoicing off", async () => {
    renderMenu({ initiallyOpen: true });
    const menu = await screen.findByRole("menu", { name: "Add" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Add a debt", "Choose quick actions"]);
  });

  it("stays closed otherwise, and takes the focus its button had", () => {
    renderMenu({ initiallyFocused: true });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add" }));
  });
});
