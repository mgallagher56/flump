import { light, spacing } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { AccessibilityInfo, BackHandler, Dimensions, StyleSheet } from "react-native";
import { moreFooterEntries } from "../../navigation/pageSwitches";
import { stringProp } from "../../testing/hostTree";
import { styleOf } from "../../testing/pageLayout";
import { onPlatform } from "../../testing/platformOs";
import { isStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { Sidebar } from "./Sidebar";
import type { SidebarProps } from "./Sidebar";
import { sidebarStates } from "./Sidebar.states";
import {
  hasMoreAbove,
  hasMoreBelow,
  listFadeHeight,
  listFadeSolidFrom,
  listPaddingTop,
  listTopClearance,
  shouldPinAccount,
  sidebarColumnWidth,
} from "./Sidebar.styles";
import type { SidebarHeights } from "./Sidebar.styles";

async function sidebar(props: SidebarProps) {
  const handlers = {
    onOpen: jest.fn(),
    onSendFeedback: jest.fn(),
    onSignOut: jest.fn(),
    onQuickAction: jest.fn(),
    onChooseQuickActions: jest.fn(),
    onRailChange: jest.fn(),
  };
  const view = await render(
    <ThemeProvider scheme="light">
      <Sidebar {...props} {...handlers} />
    </ThemeProvider>,
  );
  return { ...handlers, view };
}

/** The ids of the rows and group headings, top to bottom (stamps left out). */
const rowIds = () =>
  screen
    .getAllByTestId(/^sidebar-(row|group)-[A-Za-z]+$/)
    .map((node) => stringProp(node, "testID"));

/** The sidebar column's drawn width. */
function columnWidth() {
  const style: unknown = screen.getByTestId("sidebar-column", { includeHiddenElements: true }).props
    .style;
  return viewStyle(isStyle(style) ? style : null).width;
}

/** The sidebar and pages together, found even while hidden from screen readers. */
const frame = () => screen.getByTestId("sidebar-frame", { includeHiddenElements: true });

/** A React Native `onLayout` event with the given height at the default sidebar width. */
const layoutEvent = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: 264, height } },
});

/** Lays out one part of the sidebar at `height`. */
const measure = (testID: string, height: number) =>
  fireEvent(screen.getByTestId(testID), "layout", layoutEvent(height));

/** Heights at the default text size, with a group of four pages open. */
const HEIGHTS: SidebarHeights = {
  column: 1000,
  account: 186,
  brand: 36,
  add: 60,
  pages: 448,
  footer: 152,
  openGroup: 192,
};

/** The shortest column that holds every row of `HEIGHTS` with the groups folded. */
const ENOUGH = 799;

/** Lays out the whole sidebar in a column of this height. */
async function measureParts(column: number) {
  await measure("sidebar-column", column);
  await measure("sidebar-brand", HEIGHTS.brand);
  await measure("sidebar-add-place", HEIGHTS.add);
  await measure("sidebar-pages", HEIGHTS.pages);
  await measure("sidebar-open-group", HEIGHTS.openGroup);
  await measure("sidebar-footer-rows", HEIGHTS.footer);
  await measure("sidebar-account-rows", HEIGHTS.account);
}

const pinned = () => screen.queryByTestId("sidebar-pinned");

/** The scroll list's foot fade, or null. */
const fade = () => screen.queryByTestId("sidebar-list-fade", { includeHiddenElements: true });

/** The scroll list's top fade, or null. */
const topFade = () =>
  screen.queryByTestId("sidebar-list-top-fade", { includeHiddenElements: true });

/** The row with this testID inside the scroll list, or null when it sits elsewhere. */
const inList = (id: string) => within(screen.getByTestId("sidebar-list")).queryByTestId(id);

/** The collapse button and the switch, top to bottom. */
const brandParts = () =>
  screen
    .getByTestId("sidebar-brand")
    .queryAll((node) => ["sidebar-toggle", "sidebar-space"].includes(String(node.props.testID)))
    .map((node) => stringProp(node, "testID"));

describe("Sidebar", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

  it("lists Home, the default pages in web's groups, then the footer, with Income one row", async () => {
    await sidebar(sidebarStates.defaultPages);
    expect(screen.getByText("Flump")).toBeOnTheScreen();
    // Accounts is current: no group holds it, so both groups start closed.
    expect(rowIds()).toEqual([
      "sidebar-row-home",
      "sidebar-row-budget",
      "sidebar-row-takeHome",
      "sidebar-group-savingsAndPension",
      "sidebar-group-borrowing",
      // Accounts sits with Settings, not among the areas (owner, 12 Dec 2026).
      "sidebar-row-accounts",
      "sidebar-group-toolsAndGuides",
      "sidebar-row-settings",
      "sidebar-row-profile",
    ]);
    expect(screen.getByTestId("sidebar-row-takeHome")).toHaveTextContent("Income");
    expect(screen.getByTestId("sidebar-group-borrowing")).toHaveTextContent("Debt and borrowing");
  });

  it("with the switch and a long business name, holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<Sidebar {...sidebarStates.spaceSwitch} />);
  });

  it("has the Plus tag by the logo for a person on Flump Plus only, and holds at 200% text", async () => {
    const { view } = await sidebar({ ...sidebarStates.spaceSwitch, hasPlusLook: true });
    expect(within(screen.getByTestId("sidebar-brand")).getByText("Plus")).toBeOnTheScreen();
    await view.unmount();
    await sidebar(sidebarStates.defaultPages);
    expect(screen.queryByTestId("plus-tag")).toBeNull();
    await screen.unmount();
    await expectHoldsAtDoubleText(<Sidebar {...sidebarStates.spaceSwitch} hasPlusLook />);
  });

  it("is 264 wide at the default text size", async () => {
    const spy = jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale: 1 });
    try {
      await sidebar(sidebarStates.defaultPages);
      expect(columnWidth()).toBe(264);
    } finally {
      spy.mockRestore();
    }
  });

  it("grows with the text size, so its names keep their room: 528 wide at 200%, its menu beside it", async () => {
    const spy = jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale: 2 });
    try {
      await sidebar({ ...sidebarStates.defaultPages, initiallyMenuOpen: true });
      expect(columnWidth()).toBe(528);
      const place: unknown = screen.getByTestId("sidebar-menu-place").props.style;
      expect(viewStyle(isStyle(place) ? place : null).paddingLeft).toBe(
        528 + StyleSheet.hairlineWidth + spacing["3"],
      );
    } finally {
      spy.mockRestore();
    }
  });

  it("marks the current row as selected, in the primary subtle fill and primary ink", async () => {
    await sidebar(sidebarStates.defaultPages);
    const current = screen.getByTestId("sidebar-row-accounts");
    expect(current).toBeSelected();
    expect(screen.getByTestId("sidebar-row-budget")).not.toBeSelected();
    expect(current).toHaveStyle({ backgroundColor: light.colors["primary.subtle"] });
    expect(screen.getByText("Accounts")).toHaveStyle({ color: light.colors.primary });
    expect(screen.getByText("Budget")).toHaveStyle({ color: light.colors["text.secondary"] });
  });

  it("keeps every row and group heading over 44 points tall: Pressable's 48 point target", async () => {
    await sidebar(sidebarStates.everyPage);
    for (const id of ["sidebar-row-home", "sidebar-group-taxAndPay", "sidebar-row-pension"]) {
      expect(screen.getByTestId(id)).toHaveStyle({ minHeight: 48 });
    }
  });

  it("starts with the group holding the current page open, and opens one group at a time", async () => {
    await sidebar(sidebarStates.everyPage);
    const group = screen.getByTestId("sidebar-group-savingsAndPension");
    expect(group).toBeExpanded();
    expect(screen.getByTestId("sidebar-row-pension")).toBeSelected();
    const borrowing = screen.getByTestId("sidebar-group-borrowing");
    expect(borrowing).not.toBeExpanded();
    expect(screen.queryByTestId("sidebar-row-debt")).toBeNull();

    await userEvent.setup().press(borrowing);
    expect(borrowing).toBeExpanded();
    expect(screen.getByTestId("sidebar-row-debt")).toHaveTextContent("Cards and loans");
    expect(group).not.toBeExpanded();
    expect(screen.queryByTestId("sidebar-row-pension")).toBeNull();
    await userEvent.setup().press(borrowing);
    expect(borrowing).not.toBeExpanded();
  });

  it("folds the calculators and the guides into one group, open on a page it holds", async () => {
    await sidebar({ ...sidebarStates.defaultPages, currentKey: "learn" });
    const group = screen.getByTestId("sidebar-group-toolsAndGuides");
    expect(group).toHaveTextContent("Tools and guides");
    expect(group).toBeExpanded();
    expect(screen.getByTestId("sidebar-row-learn")).toBeSelected();
    expect(screen.getByTestId("sidebar-row-tools")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-row-moneyHelp")).toBeOnTheScreen();
  });

  it("opens the group the current page moves into", async () => {
    const { view } = await sidebar(sidebarStates.defaultPages);
    expect(screen.getByTestId("sidebar-group-borrowing")).not.toBeExpanded();
    await view.rerender(
      <ThemeProvider scheme="light">
        <Sidebar {...sidebarStates.defaultPages} currentKey="mortgage" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("sidebar-group-borrowing")).toBeExpanded();
    expect(screen.getByTestId("sidebar-row-mortgage")).toBeSelected();
  });

  it("marks the Imports row with what waits for review, and only while something does", async () => {
    const props = { ...sidebarStates.everyPage, footerPages: moreFooterEntries() };
    const { view } = await sidebar({ ...props, waitingImports: 2 });
    expect(screen.getByTestId("sidebar-row-imports-badge")).toHaveTextContent("2 waiting");
    await view.rerender(
      <ThemeProvider scheme="light">
        <Sidebar {...props} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("sidebar-row-imports")).toBeOnTheScreen();
    expect(screen.queryByTestId("sidebar-row-imports-badge")).toBeNull();
  });

  it("opens each row by its key, and does nothing for the current one", async () => {
    const { onOpen } = await sidebar(sidebarStates.everyPage);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("sidebar-row-home"));
    // Pay is a group here (Self Assessment and Work log are on): open it first.
    await user.press(screen.getByTestId("sidebar-group-taxAndPay"));
    await user.press(screen.getByTestId("sidebar-row-tax"));
    // Opening Pay folded the group of the current page.
    await user.press(screen.getByTestId("sidebar-group-savingsAndPension"));
    await user.press(screen.getByTestId("sidebar-row-savings"));
    await user.press(screen.getByTestId("sidebar-row-pension"));
    await user.press(screen.getByTestId("sidebar-group-toolsAndGuides"));
    await user.press(screen.getByTestId("sidebar-row-learn"));
    await user.press(screen.getByTestId("sidebar-row-profile"));
    expect(onOpen.mock.calls).toEqual([["home"], ["tax"], ["savings"], ["learn"], ["profile"]]);
  });

  it("on a page under the current row (Accounts' history), a tap on that row opens it", async () => {
    const { onOpen } = await sidebar({ ...sidebarStates.defaultPages, currentAtRoot: false });
    const current = screen.getByTestId("sidebar-row-accounts");
    // Still the current place, but not its own page.
    expect(current).toBeSelected();
    await userEvent.setup().press(current);
    expect(onOpen.mock.calls).toEqual([["accounts"]]);
  });

  it("on its own page, a tap on the current row (in a group or the foot) does nothing", async () => {
    const pension = await sidebar(sidebarStates.everyPage);
    await userEvent.setup().press(screen.getByTestId("sidebar-row-pension"));
    expect(pension.onOpen).not.toHaveBeenCalled();
    const settings = await sidebar(sidebarStates.noAdd);
    // The screen now holds the second render only.
    const row = screen.getByTestId("sidebar-row-settings");
    expect(row).toBeSelected();
    await userEvent.setup().press(row);
    expect(settings.onOpen).not.toHaveBeenCalled();
  });

  it("closed over the current page, a group heading is marked and announced in its place", async () => {
    await sidebar(sidebarStates.everyPage);
    const group = screen.getByTestId("sidebar-group-savingsAndPension");
    const borrowing = screen.getByTestId("sidebar-group-borrowing");
    // Open, the row itself is marked, not the heading.
    expect(group).not.toBeSelected();
    expect(group).not.toHaveStyle({ backgroundColor: light.colors["primary.subtle"] });
    await userEvent.setup().press(group);
    expect(group).not.toBeExpanded();
    expect(group).toBeSelected();
    expect(group).toHaveStyle({ backgroundColor: light.colors["primary.subtle"] });
    expect(screen.getByText("Savings and retirement")).toHaveStyle({ color: light.colors.primary });
    // A closed group without the current page is not.
    expect(borrowing).not.toBeSelected();
    expect(screen.getByText("Debt and borrowing")).toHaveStyle({
      color: light.colors["text.secondary"],
    });
    // Opened again, the mark moves back to the row.
    await userEvent.setup().press(group);
    expect(group).not.toBeSelected();
    expect(screen.getByTestId("sidebar-row-pension")).toBeSelected();
  });

  it("names the Profile row with the person's name, or Profile with none saved", async () => {
    await sidebar(sidebarStates.defaultPages);
    const row = screen.getByTestId("sidebar-row-profile");
    expect(row).toHaveTextContent("Sam Taylor");
    expect(row).toHaveProp("accessibilityLabel", "Profile, Sam Taylor");
    await sidebar(sidebarStates.noAdd);
    expect(screen.getAllByTestId("sidebar-row-profile").at(-1)).toHaveTextContent("Profile");
  });

  it("holds the colour theme switch at the foot, after Settings and before Profile", async () => {
    // As on a phone's More: the choice is in the menu, not in a strip over the pages.
    await sidebar(sidebarStates.defaultPages);
    // Not `accessible` itself (as OptionList), which would make one element of it on iOS: by id.
    const group = screen.getByTestId("sidebar-theme");
    expect([group.props.accessibilityRole, group.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Colour theme",
    ]);
    const order = screen
      .getAllByTestId(/^(sidebar-row-settings|sidebar-theme|sidebar-row-profile)$/)
      .map((node) => stringProp(node, "testID"));
    expect(order).toEqual(["sidebar-row-settings", "sidebar-theme", "sidebar-row-profile"]);
  });

  it("sends feedback and signs out from the foot", async () => {
    const { onSendFeedback, onSignOut } = await sidebar(sidebarStates.defaultPages);
    await userEvent.setup().press(screen.getByTestId("sidebar-send-feedback"));
    await userEvent.setup().press(screen.getByRole("button", { name: "Sign out" }));
    expect(onSendFeedback).toHaveBeenCalledTimes(1);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("offers no Add where the plus would be hidden", async () => {
    await sidebar(sidebarStates.noAdd);
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
  });

  it("Add opens the page's menu: its own action first, then the quick actions", async () => {
    const pageAction = jest.fn();
    const props: SidebarProps = {
      ...sidebarStates.defaultPages,
      menu: {
        pageActions: [{ id: "add-account", label: "Add account", onPress: pageAction }],
        quickActions: ["addExpense", "checkIn"],
      },
    };
    const { onQuickAction, onChooseQuickActions } = await sidebar(props);
    const add = screen.getByRole("button", { name: "Add" });
    expect(add.props.accessibilityState).toMatchObject({ expanded: false });
    const user = userEvent.setup();

    await user.press(add);
    // Hidden from screen readers with the rest while the menu is open, but it says so.
    expect(
      screen.getByTestId("sidebar-add", { includeHiddenElements: true }).props.accessibilityState,
    ).toMatchObject({ expanded: true });
    expect(screen.getByTestId("quick-actions-page-add-account")).toBeOnTheScreen();
    await user.press(screen.getByTestId("quick-actions-page-add-account"));
    expect(pageAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();

    await user.press(add);
    await user.press(screen.getByTestId("quick-actions-item-checkIn"));
    expect(onQuickAction).toHaveBeenCalledWith("checkIn");

    await user.press(add);
    await user.press(screen.getByTestId("quick-actions-choose"));
    expect(onChooseQuickActions).toHaveBeenCalledTimes(1);
  });

  it("Android: Add leaves the state unsaid, as the focus moves into the menu", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    announce.mockClear();
    await onPlatform("android", async () => {
      await sidebar(sidebarStates.defaultPages);
      await fireEvent.press(screen.getByTestId("sidebar-add"));
      expect(screen.getByTestId("quick-actions-menu")).toBeOnTheScreen();
    });
    expect(announce).not.toHaveBeenCalled();
  });

  it("closes the menu with Close or the scrim, running nothing", async () => {
    const { onQuickAction } = await sidebar({
      ...sidebarStates.defaultPages,
      initiallyMenuOpen: true,
    });
    const user = userEvent.setup();
    expect(screen.getByTestId("quick-actions-menu")).toBeOnTheScreen();
    await user.press(screen.getByTestId("quick-actions-close"));
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    await user.press(screen.getByTestId("sidebar-add"));
    await user.press(screen.getByTestId("sidebar-menu-scrim"));
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    expect(onQuickAction).not.toHaveBeenCalled();
  });

  it("an open menu does not outlive Add: Add back later starts closed", async () => {
    const { view } = await sidebar({ ...sidebarStates.defaultPages, initiallyMenuOpen: true });
    const again = (menu: SidebarProps["menu"]) =>
      view.rerender(
        <ThemeProvider scheme="light">
          <Sidebar {...sidebarStates.defaultPages} initiallyMenuOpen menu={menu} />
        </ThemeProvider>,
      );
    await again(null);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    await again(sidebarStates.defaultPages.menu);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    expect(screen.getByTestId("sidebar-add").props.accessibilityState).toMatchObject({
      expanded: false,
    });
  });

  it("hidden, draws only the pages, and no Add; shown again, the same pages stay", async () => {
    const page = <Text>The page</Text>;
    const { view } = await sidebar({ ...sidebarStates.defaultPages, shown: false, children: page });
    expect(screen.queryByTestId("sidebar")).toBeNull();
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
    expect(screen.getByText("The page")).toBeOnTheScreen();
    await view.rerender(
      <ThemeProvider scheme="light">
        <Sidebar {...sidebarStates.defaultPages}>{page}</Sidebar>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("sidebar")).toBeOnTheScreen();
    expect(screen.getByText("The page")).toBeOnTheScreen();
  });

  it("while the menu is open, the sidebar and pages are hidden from screen readers", async () => {
    await sidebar(sidebarStates.defaultPages);
    expect(frame()).toHaveProp("accessibilityElementsHidden", false);
    await userEvent.setup().press(screen.getByTestId("sidebar-add"));
    expect(frame()).toHaveProp("accessibilityElementsHidden", true);
    expect(frame()).toHaveProp("importantForAccessibility", "no-hide-descendants");
  });

  it("Android's back button closes the menu and goes no further", async () => {
    const handlers: Array<Parameters<typeof BackHandler.addEventListener>[1]> = [];
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      handlers.push(handler);
      return {
        remove: () => {
          handlers.splice(handlers.indexOf(handler), 1);
        },
      };
    });
    await sidebar(sidebarStates.menuOpen);
    expect(screen.getByTestId("quick-actions-menu")).toBeOnTheScreen();
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = handlers.at(-1)?.({ type: "hardwareBackPress", timeStamp: 0 });
    });
    expect(handled).toBe(true);
    expect(screen.queryByTestId("quick-actions-menu")).toBeNull();
    expect(handlers).toHaveLength(0);
  });

  it("leaves out a chosen page whose area is not open yet, and says nothing is coming soon", async () => {
    await sidebar(sidebarStates.earlyAccess);
    expect(screen.queryByTestId("sidebar-row-accounts")).toBeNull();
    expect(screen.getByTestId("sidebar-row-budget")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-row-takeHome")).toBeOnTheScreen();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
  });

  it("keeps the footer page rows in the scroll list, behind a hairline", async () => {
    await sidebar(sidebarStates.everyPage);
    const list = screen.getByTestId("sidebar-list");
    for (const id of [
      "sidebar-row-accounts",
      "sidebar-group-toolsAndGuides",
      "sidebar-row-settings",
    ]) {
      expect(within(list).getByTestId(id)).toBeOnTheScreen();
    }
    expect(within(list).getByTestId("sidebar-footer")).toHaveStyle({
      borderTopWidth: StyleSheet.hairlineWidth,
    });
  });

  it("pins the theme switch, Profile, Send feedback and Sign out below the scroll list by default, inset with a hairline", async () => {
    await sidebar(sidebarStates.everyPage);
    const list = screen.getByTestId("sidebar-list");
    const column = screen.getByTestId("sidebar-column");
    // The switch with them: at the list's end, the fading foot cut it in half (22 December 2026).
    for (const id of [
      "sidebar-theme",
      "sidebar-row-profile",
      "sidebar-send-feedback",
      "sidebar-sign-out",
    ]) {
      expect(within(list).queryByTestId(id)).toBeNull();
      expect(within(screen.getByTestId("sidebar-pinned")).getByTestId(id)).toBeOnTheScreen();
    }
    expect(within(column).getByTestId("sidebar-sign-out")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-pinned")).toHaveStyle({
      borderTopWidth: StyleSheet.hairlineWidth,
      marginHorizontal: spacing["3"],
    });
  });

  it("while the menu is open, the pinned Sign out is still in the frame hidden from screen readers", async () => {
    await sidebar(sidebarStates.everyPage);
    await userEvent.setup().press(screen.getByTestId("sidebar-add"));
    const signOut = within(frame()).getByTestId("sidebar-sign-out", {
      includeHiddenElements: true,
    });
    expect(signOut).toBeOnTheScreen();
    expect(frame()).toHaveProp("accessibilityElementsHidden", true);
    expect(frame()).toHaveProp("importantForAccessibility", "no-hide-descendants");
    const list = screen.getByTestId("sidebar-list", { includeHiddenElements: true });
    expect(
      within(list).queryByTestId("sidebar-sign-out", { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("moves the account rows to the end of the scroll list when the other rows do not fit above them, and pins them back when room returns", async () => {
    await sidebar(sidebarStates.everyPage);

    await measureParts(ENOUGH);
    expect(inList("sidebar-sign-out")).toBeNull();
    expect(screen.getByTestId("sidebar-pinned")).toBeOnTheScreen();

    // A 7 inch tablet on its side: they drop to the end of the scroll list, after the page rows.
    await measure("sidebar-column", 672);
    expect(screen.queryByTestId("sidebar-pinned")).toBeNull();
    expect(
      within(screen.getByTestId("sidebar-list"))
        .getAllByTestId(/^sidebar-(row-settings|theme|row-profile|send-feedback|sign-out)$/)
        .map((node) => stringProp(node, "testID")),
    ).toEqual([
      "sidebar-row-settings",
      "sidebar-theme",
      "sidebar-row-profile",
      "sidebar-send-feedback",
      "sidebar-sign-out",
    ]);

    // Smaller text, measured from inside the list, makes the room: pinned again.
    await measure("sidebar-column", ENOUGH - 20);
    expect(pinned()).toBeNull();
    await measure("sidebar-account-rows", HEIGHTS.account - 20);
    expect(pinned()).not.toBeNull();

    // Turned upright: pinned.
    await measure("sidebar-column", 1000);
    expect(inList("sidebar-sign-out")).toBeNull();
    expect(screen.getByTestId("sidebar-pinned")).toBeOnTheScreen();
  });

  it("keeps the account rows where they are as a group opens and folds", async () => {
    const user = userEvent.setup();
    await sidebar(sidebarStates.everyPage);
    await measureParts(ENOUGH);
    expect(pinned()).not.toBeNull();

    // Another group opened: the list changes first, then the group's own rows are measured.
    const borrowing = screen.getByTestId("sidebar-group-borrowing");
    expect(borrowing).not.toBeExpanded();
    await user.press(borrowing);
    await measure("sidebar-pages", 544);
    expect(pinned()).not.toBeNull();
    await measure("sidebar-open-group", 288);
    expect(pinned()).not.toBeNull();

    // One in the footer: the pages shrink and the footer grows.
    await user.press(screen.getByTestId("sidebar-group-toolsAndGuides"));
    await measure("sidebar-pages", 256);
    await measure("sidebar-footer-rows", 296);
    await measure("sidebar-open-group", 144);
    expect(pinned()).not.toBeNull();

    // Folded: the last group's height is forgotten, so a column too short is seen as such.
    await user.press(screen.getByTestId("sidebar-group-toolsAndGuides"));
    await measure("sidebar-footer-rows", 152);
    expect(pinned()).not.toBeNull();
    await measure("sidebar-column", ENOUGH - 1);
    expect(pinned()).toBeNull();
  });

  it("keeps the account rows where they are as Add comes and goes", async () => {
    const { view } = await sidebar(sidebarStates.everyPage);
    await measureParts(ENOUGH - 1);
    expect(pinned()).toBeNull();
    // Typing, offline or on Settings there is no Add, and 64 points more room.
    await view.rerender(
      <ThemeProvider scheme="light">
        <Sidebar {...sidebarStates.everyPage} menu={null} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
    await measure("sidebar-column", ENOUGH - 1);
    expect(pinned()).toBeNull();
  });

  it.each<[string, Partial<SidebarHeights>, boolean]>([
    ["before the column is measured", { column: 0 }, true],
    ["before the list is measured", { column: 672, pages: 0 }, true],
    ["with exactly enough room for the folded groups", { column: ENOUGH }, true],
    ["a point short", { column: ENOUGH - 1 }, false],
    ["on a 7 inch tablet on its side", { column: 672 }, false],
    ["with few pages on the same tablet", { column: 672, pages: 128, openGroup: 0 }, true],
  ])("shouldPinAccount %s", (_name, heights, expected) => {
    expect(shouldPinAccount({ ...HEIGHTS, ...heights }, spacing)).toBe(expected);
  });

  it("fades the foot of the scroll list over the pinned rows only while more of it is below", async () => {
    await sidebar(sidebarStates.everyPage);
    const list = screen.getByTestId("sidebar-list");
    const scrollTo = (y: number) =>
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 264, height: 900 },
          layoutMeasurement: { width: 264, height: 600 },
        },
      });

    // The whole list in view: no fade.
    await fireEvent(list, "layout", layoutEvent(600));
    await fireEvent(list, "contentSizeChange", 264, 600);
    expect(fade()).toBeNull();

    // A group opened, the list runs on below: its foot fades, a cue taking no touches.
    await fireEvent(list, "contentSizeChange", 264, 900);
    expect(fade()).not.toBeNull();
    expect(fade()?.props.pointerEvents).toBe("none");
    // Over the list, not in it, so it stays at the foot as the list scrolls.
    expect(
      within(list).queryByTestId("sidebar-list-fade", { includeHiddenElements: true }),
    ).toBeNull();
    expect(fade()).toHaveStyle({
      position: "absolute",
      bottom: 0,
      height: spacing["12"],
    });

    // Scrolled to the end: the last row shows whole, unfaded.
    await scrollTo(300);
    expect(fade()).toBeNull();
    await scrollTo(100);
    expect(fade()).not.toBeNull();

    // The account rows dropped into the list (large text): the list's end is the sidebar's own,
    // with nothing pinned to fade over.
    await measureParts(672);
    expect(screen.queryByTestId("sidebar-pinned")).toBeNull();
    expect(fade()).toBeNull();
  });

  it.each([
    [0, 900, 0, false],
    [600, 600, 0, false],
    [600, 601, 0, false],
    [600, 602, 0, true],
    [600, 900, 298, true],
    [600, 900, 299, false],
    [600, 900, 300, false],
  ])(
    "hasMoreBelow(%i, %i, %i) is %s",
    (viewport: number, content: number, offset: number, expected: boolean) => {
      expect(hasMoreBelow(viewport, content, offset)).toBe(expected);
    },
  );

  it("fades the top of the scroll list only while it is scrolled down", async () => {
    await sidebar(sidebarStates.everyPage);
    const list = screen.getByTestId("sidebar-list");
    const scrollTo = (y: number) =>
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 264, height: 900 },
          layoutMeasurement: { width: 264, height: 600 },
        },
      });
    await fireEvent(list, "layout", layoutEvent(600));
    await fireEvent(list, "contentSizeChange", 264, 900);

    // At rest: nothing above, no top fade.
    expect(topFade()).toBeNull();

    // Scrolled down: it fades, a cue taking no touches, over the list rather than in it.
    await scrollTo(100);
    expect(topFade()).not.toBeNull();
    expect(topFade()?.props.pointerEvents).toBe("none");
    expect(topFade()?.props.accessibilityElementsHidden).toBe(true);
    expect(
      within(list).queryByTestId("sidebar-list-top-fade", { includeHiddenElements: true }),
    ).toBeNull();
    expect(topFade()).toHaveStyle({ position: "absolute", top: 0, height: spacing["6"] });
    // The foot fade is unchanged beside it.
    expect(fade()).not.toBeNull();

    // Scrolled back to the top: gone.
    await scrollTo(0);
    expect(topFade()).toBeNull();
  });

  it.each([
    [0, false],
    [1, false],
    [2, true],
    [300, true],
    [-20, false],
  ])("hasMoreAbove(%i) is %s", (offset: number, expected: boolean) => {
    expect(hasMoreAbove(offset)).toBe(expected);
  });

  it("gives the scroll viewport its own top clearance, the list's padding making up the rest", () => {
    expect(listTopClearance(spacing)).toBe(spacing["3"]);
    expect(listPaddingTop(spacing) + listTopClearance(spacing)).toBe(spacing["5"]);
  });

  it("fades over 48 points, solid over the last 16, so a row cut at the edge never shows as a strip", () => {
    expect(listFadeHeight(spacing)).toBe(48);
    expect(listFadeSolidFrom(spacing) * listFadeHeight(spacing)).toBeCloseTo(32);
  });

  it("starts under a resized iPad window's own buttons, which covered the logo", async () => {
    await sidebar(sidebarStates.defaultPages);
    expect(screen.getByTestId("sidebar").props.cornerAdaptation).toBe("vertical");
  });

  it("collapsed, shows one icon for each area and page, named for screen readers", async () => {
    await sidebar(sidebarStates.rail);
    const names = screen
      .getAllByTestId(/^sidebar-(row|area)-[A-Za-z]+$/)
      .map((node) => stringProp(node, "accessibilityLabel"));
    expect(names).toEqual([
      "Home",
      "Budget",
      "Income",
      "Savings and retirement",
      "Debt and borrowing",
      "Accounts",
      "Tools and guides",
      "Settings",
      "Imports, 2 waiting",
      "Profile, Sam Taylor",
    ]);
    expect(screen.queryByText("Accounts")).toBeNull();
    expect(screen.queryByTestId("sidebar-theme")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-area-savingsAndPension")).toBeSelected();
    expect(screen.getByTestId("sidebar-area-borrowing")).not.toBeSelected();
  });

  it("collapsed, an area's icon opens its first page, also from another page of the area", async () => {
    const { onOpen } = await sidebar(sidebarStates.rail);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("sidebar-area-borrowing"));
    await user.press(screen.getByTestId("sidebar-area-toolsAndGuides"));
    await user.press(screen.getByTestId("sidebar-area-savingsAndPension"));
    expect(onOpen.mock.calls).toEqual([["debt"], ["tools"], ["savings"]]);
  });

  it("collapsed on an area's first page, its icon does nothing", async () => {
    const { onOpen } = await sidebar({ ...sidebarStates.rail, currentKey: "savings" });
    await userEvent.setup().press(screen.getByTestId("sidebar-area-savingsAndPension"));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("collapsed, keeps Imports only while one waits or it is in view", async () => {
    const { view } = await sidebar({ ...sidebarStates.rail, waitingImports: 0 });
    expect(screen.queryByTestId("sidebar-row-imports")).toBeNull();
    await view.rerender(
      <ThemeProvider scheme="light">
        <Sidebar {...sidebarStates.rail} waitingImports={0} currentKey="imports" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("sidebar-row-imports")).toBeSelected();
  });

  it("one button collapses the menu and opens it again", async () => {
    const open = await sidebar(sidebarStates.defaultPages);
    expect(screen.getByTestId("sidebar-toggle")).toBeExpanded();
    await userEvent.setup().press(screen.getByRole("button", { name: "Collapse menu" }));
    expect(open.onRailChange.mock.calls).toEqual([[true]]);
    await open.view.unmount();
    const { onRailChange } = await sidebar(sidebarStates.rail);
    expect(screen.getByTestId("sidebar-toggle")).not.toBeExpanded();
    await userEvent.setup().press(screen.getByRole("button", { name: "Expand menu" }));
    expect(onRailChange.mock.calls).toEqual([[false]]);
  });

  it.each([false, true])(
    "draws the switch under the button that collapses the menu, so it cannot move it (collapsed: %s)",
    async (rail) => {
      await sidebar({ ...sidebarStates.spaceSwitch, rail });
      expect(brandParts()).toEqual(["sidebar-toggle", "sidebar-space"]);
      expect(
        within(screen.getByTestId("sidebar-space")).getByTestId("space-switch"),
      ).toBeOnTheScreen();
    },
  );

  it("while the pages are not known, draws no Add, Home, page or footer row, and keeps the account rows", async () => {
    await sidebar({ ...sidebarStates.defaultPages, entries: [], waiting: true });
    expect(rowIds()).toEqual(["sidebar-row-profile"]);
    expect(screen.queryByTestId("sidebar-add")).toBeNull();
    expect(screen.queryByTestId("sidebar-footer")).toBeNull();
    expect(screen.getByTestId("sidebar-toggle")).toBeOnTheScreen();
    expect(screen.getByTestId("sidebar-sign-out")).toBeOnTheScreen();
  });

  it("with no business, keeps no room for the switch", async () => {
    await sidebar(sidebarStates.defaultPages);
    expect(screen.queryByTestId("sidebar-space")).toBeNull();
  });

  it("collapsed, Add still opens the page's menu", async () => {
    await sidebar(sidebarStates.rail);
    await userEvent.setup().press(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByTestId("quick-actions-page-add-account")).toBeOnTheScreen();
  });

  // 32 point stamp and 20 either side; the stamp stops growing at 200% text.
  it.each([
    [0.8, 72],
    [1, 72],
    [2, 104],
    [3, 104],
  ])("collapsed at text size %f, is %i wide", (scale, width) => {
    expect(sidebarColumnWidth(scale, true)).toBe(width);
  });
});
