import { Plus } from "@flump/icons/web";
import { PageActionsProvider, useRegisterPageActions } from "@repo/ui";
import type { MenuEntry, PageAction } from "@repo/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FC } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import type { QuickActionsProfile } from "../quickActions";
import { QUICK_ACTIONS_BUTTON_ID } from "../quickActions";
import {
  buildBusinessAddMenu,
  buildQuickActionsMenu,
  QuickActionsButton,
} from "./QuickActionsButton";
import type { QuickActionsMenuInput } from "./QuickActionsButton";
import { quickActionsSpot } from "./QuickActionsButton.styles";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

/** What each entry shows: "label:" for a group label, "---" for a separator, else the item. */
const shape = (entries: Array<MenuEntry>) =>
  entries.map((e) =>
    e.type === "separator" ? "---" : e.type === "label" ? `${e.label}:` : e.label,
  );

const ACCOUNTS_PAGE: Array<PageAction> = [
  { id: "check-in", label: "Start monthly check-in", variant: "outline", quickAction: "checkIn" },
  { id: "add", label: "Add account", icon: Plus, quickAction: "addAccount" },
];

describe("buildBusinessAddMenu", () => {
  it("offers each kind of record once, whatever the page adds itself", () => {
    const run = vi.fn();
    expect(shape(buildBusinessAddMenu([], run))).toEqual([
      "Add a payment",
      "Add a cost",
      "Add money in",
      "Add a date",
    ]);
    const onSelect = vi.fn();
    const entries = buildBusinessAddMenu(
      [{ id: "business-add-cost", label: "Add a cost", onSelect }],
      run,
    );
    expect(shape(entries)).toEqual(["Add a cost", "Add a payment", "Add money in", "Add a date"]);
    for (const entry of entries) {
      if ("onSelect" in entry) {
        entry.onSelect?.(new Event("select"));
      }
    }
    expect(run.mock.calls).toEqual([
      [{ onSelect, href: undefined }],
      [{ href: "/app/business/payments?add=1" }],
      [{ href: "/app/business/money-in?add=1" }],
      [{ href: "/app/business/dates?add=1" }],
    ]);
  });
});

describe("buildQuickActionsMenu", () => {
  it("lists the page's actions, then the person's quick actions, then the Settings link", () => {
    const entries = buildQuickActionsMenu({
      pageActions: [{ id: "debt-add", label: "Add a debt", quickAction: "addDebt" }],
      quickActions: ["addExpense", "addAccount"],
      run: vi.fn(),
    });
    expect(shape(entries)).toEqual([
      "On this page:",
      "Add a debt",
      "---",
      "Your quick actions:",
      "Add a budget expense",
      "Add an account",
      "---",
      "Choose quick actions",
    ]);
  });

  it("lists the page's main action first, before a companion the section draws first", () => {
    const entries = buildQuickActionsMenu({
      pageActions: [
        { id: "c1", label: "Companion one", variant: "outline" },
        { id: "main", label: "Main", variant: "primary" },
        { id: "c2", label: "Companion two", variant: "outline" },
      ],
      quickActions: [],
      run: vi.fn(),
    });
    expect(shape(entries).slice(0, 4)).toEqual([
      "On this page:",
      "Main",
      "Companion one",
      "Companion two",
    ]);
  });

  it("leaves out a quick action the page already lists", () => {
    const entries = buildQuickActionsMenu({
      pageActions: ACCOUNTS_PAGE,
      quickActions: ["addExpense", "addAccount", "checkIn"],
      run: vi.fn(),
    });
    expect(shape(entries)).toEqual([
      "On this page:",
      "Add account",
      "Start monthly check-in",
      "---",
      "Your quick actions:",
      "Add a budget expense",
      "---",
      "Choose quick actions",
    ]);
  });

  it("drops a part with nothing in it, and its label", () => {
    expect(
      shape(buildQuickActionsMenu({ pageActions: [], quickActions: [], run: vi.fn() })),
    ).toEqual(["Choose quick actions"]);
    expect(
      shape(buildQuickActionsMenu({ pageActions: [], quickActions: ["checkIn"], run: vi.fn() })),
    ).toEqual(["Your quick actions:", "Start monthly check-in", "---", "Choose quick actions"]);
    expect(
      shape(
        buildQuickActionsMenu({
          pageActions: ACCOUNTS_PAGE,
          quickActions: ["checkIn"],
          run: vi.fn(),
        }),
      ),
    ).toEqual([
      "On this page:",
      "Add account",
      "Start monthly check-in",
      "---",
      "Choose quick actions",
    ]);
  });

  it("runs a page action's own onSelect and link, and each quick action's deep link", () => {
    const run = vi.fn<QuickActionsMenuInput["run"]>();
    const onSelect = vi.fn();
    const entries = buildQuickActionsMenu({
      pageActions: [{ id: "a", label: "Add account", href: "/app/accounts?add=1", onSelect }],
      quickActions: ["addPensionPot", "logWork"],
      run,
    });
    for (const entry of entries) {
      if (entry.type !== "separator" && entry.type !== "label") {
        entry.onSelect?.(new Event("select"));
      }
    }
    expect(run.mock.calls.map(([target]) => target)).toEqual([
      { onSelect, href: "/app/accounts?add=1" },
      { href: "/app/pension?add=1" },
      { href: "/app/invoicing#log-work" },
      { href: "/app/settings?tab=general#settings-quick-actions" },
    ]);
  });
});

const Where: FC = () => {
  const { pathname, search, hash } = useLocation();
  return <output aria-label="where">{`${pathname}${search}${hash}`}</output>;
};

const Page: FC<{ actions?: ReadonlyArray<PageAction> }> = ({ actions }) => {
  useRegisterPageActions(actions);
  return null;
};

const SIGNED_IN = { id: "1" };
const NOTHING_SAVED: QuickActionsProfile = { quickActions: null, enabledPages: [] };

const renderButton = ({
  user = SIGNED_IN,
  profile = NOTHING_SAVED,
  actions,
}: {
  user?: unknown;
  profile?: QuickActionsProfile | null;
  actions?: ReadonlyArray<PageAction>;
} = {}) =>
  render(
    <MemoryRouter initialEntries={["/app/debt"]}>
      <PageActionsProvider>
        <Page actions={actions} />
        <QuickActionsButton profile={profile} user={user} />
        <Where />
      </PageActionsProvider>
    </MemoryRouter>,
  );

const scrollTo = (y: number): void => {
  act(() => {
    Object.defineProperty(window, "scrollY", { configurable: true, value: y });
    window.dispatchEvent(new Event("scroll"));
  });
};

const plus = () => screen.getByRole("button", { name: "Quick actions" });
const items = () => screen.getAllByRole("menuitem").map((i) => i.textContent);

describe("<QuickActionsButton />", () => {
  it("is a 56px round menu button named Quick actions, drawn below md only", () => {
    renderButton();
    const button = plus();
    expect(button.id).toBe(QUICK_ACTIONS_BUTTON_ID);
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("data-variant")).toBe("primary");
    // IconButton lg: 14 = 3.5rem = 56px.
    expect(button.className).toContain("w_14");
    expect(button.className).toContain("h_14");
    // Fixed, round and below md only through its wrapper, which wins over the button recipe.
    const spot = button.parentElement?.className ?? "";
    expect(spot).toBe(quickActionsSpot());
    expect(spot).toContain("pos_fixed");
    expect(spot).toContain("md:d_none");
    expect(spot).toContain("bdr_full");
  });

  it("is not drawn for a signed-out visitor", () => {
    renderButton({ user: null });
    expect(screen.queryByRole("button", { name: "Quick actions" })).toBeNull();
  });

  it("opens a menu with the page's actions and the person's quick actions, focus inside", async () => {
    renderButton({
      actions: [{ id: "debt-add", label: "Add a debt", quickAction: "addDebt" }],
      profile: { quickActions: ["addDebt", "addSavingsAccount"], enabledPages: [] },
    });
    fireEvent.keyDown(plus(), { key: "Enter" });
    const menu = await screen.findByRole("menu", { name: "Quick actions" });
    expect(plus().getAttribute("aria-expanded")).toBe("true");
    // Add a debt is the page's own, so it is not listed again under Your quick actions.
    expect(items()).toEqual(["Add a debt", "Add a savings account", "Choose quick actions"]);
    expect(menu.textContent).toContain("On this page");
    expect(menu.textContent).toContain("Your quick actions");
    await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));
  });

  it("shows the default quick actions when none are saved, without switched-off pages", async () => {
    renderButton({ profile: { quickActions: null, enabledPages: ["accounts", "debt"] } });
    fireEvent.keyDown(plus(), { key: "Enter" });
    await screen.findByRole("menu");
    // The defaults are Add a budget expense, Add an account and the check-in; Budget is switched off.
    expect(items()).toEqual(["Add an account", "Start monthly check-in", "Choose quick actions"]);
  });

  it("shows Log work only with the invoicing switch on", async () => {
    const { unmount } = renderButton({
      profile: {
        quickActions: ["logWork", "addDebt"],
        enabledPages: [],
      },
    });
    fireEvent.keyDown(plus(), { key: "Enter" });
    await screen.findByRole("menu");
    expect(items()).toEqual(["Add a debt", "Choose quick actions"]);
    unmount();
    renderButton({
      profile: {
        quickActions: ["logWork", "addDebt"],
        enabledPages: ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
      },
    });
    fireEvent.keyDown(plus(), { key: "Enter" });
    await screen.findByRole("menu");
    expect(items()).toEqual(["Log work", "Add a debt", "Choose quick actions"]);
  });

  it("Escape closes the menu and returns focus to the plus", async () => {
    renderButton();
    fireEvent.keyDown(plus(), { key: "Enter" });
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(document.activeElement).toBe(plus());
    expect(plus().getAttribute("aria-expanded")).toBe("false");
  });

  it("runs a page action once the menu has closed and focus is back on the plus", async () => {
    let focusedWhenRun: Element | null = null;
    const onSelect = vi.fn(() => {
      focusedWhenRun = document.activeElement;
    });
    renderButton({ actions: [{ id: "debt-add", label: "Add a debt", onSelect }] });
    fireEvent.keyDown(plus(), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Add a debt" }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(focusedWhenRun).toBe(plus());
    expect(screen.getByRole("status", { name: "where" }).textContent).toBe("/app/debt");
  });

  it("follows a quick action's deep link, and the Settings link", async () => {
    renderButton({ profile: { quickActions: ["addPensionPot"], enabledPages: [] } });
    fireEvent.keyDown(plus(), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Add a pension pot" }));
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "where" }).textContent).toBe("/app/pension?add=1"),
    );
    fireEvent.keyDown(plus(), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Choose quick actions" }));
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "where" }).textContent).toBe(
        "/app/settings?tab=general#settings-quick-actions",
      ),
    );
  });

  it("follows the page it is on: a new page's actions replace the last page's", async () => {
    const { rerender } = renderButton({ actions: ACCOUNTS_PAGE });
    rerender(
      <MemoryRouter initialEntries={["/app/debt"]}>
        <PageActionsProvider>
          <Page actions={[{ id: "debt-add", label: "Add a debt" }]} />
          <QuickActionsButton profile={{ quickActions: [], enabledPages: [] }} user={{ id: "1" }} />
        </PageActionsProvider>
      </MemoryRouter>,
    );
    await act(async () => {
      fireEvent.keyDown(plus(), { key: "Enter" });
    });
    await screen.findByRole("menu");
    expect(items()).toEqual(["Add a debt", "Choose quick actions"]);
  });

  it("steps aside while the page scrolls down, but never with its menu open or in focus", async () => {
    const { container } = renderButton();
    const spot = () => container.firstElementChild;
    scrollTo(40);
    expect(spot()?.hasAttribute("data-away")).toBe(true);
    fireEvent.keyDown(plus(), { key: "Enter" });
    await screen.findByRole("menu");
    scrollTo(80);
    expect(spot()?.hasAttribute("data-away")).toBe(false);
    // Clear only without focus inside, a tap going to the page. Never `visibility: hidden`, which
    // would take it from the Tab order and from screen readers.
    expect(quickActionsSpot()).toContain("[&[data-away]:not(:focus-within)]:op_0");
    expect(quickActionsSpot()).toContain("[&[data-away]:not(:focus-within)]:pointer-events_none");
    expect(quickActionsSpot()).not.toContain("vis_hidden");
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  });
});
