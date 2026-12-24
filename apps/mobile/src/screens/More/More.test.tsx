import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, Linking, StyleSheet } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { More } from "./More";

jest.mock("expo-router", () => {
  return { Link: ({ children }: { children: unknown }) => children };
});

const HIDDEN = { includeHiddenElements: true } as const;

const atTextScale = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });

async function more(
  enabledPages?: ReadonlyArray<string> | null,
  profileName?: string | null,
  barPageKeys?: ReadonlySet<string>,
  employmentType?: string | null,
  waitingImports?: number,
  profilePicture?: string | null,
) {
  const onOpenPage = jest.fn();
  const onOpenProfile = jest.fn();
  const onSignOut = jest.fn();
  const onSendFeedback = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <More
        onOpenPage={onOpenPage}
        onOpenProfile={onOpenProfile}
        onSignOut={onSignOut}
        onSendFeedback={onSendFeedback}
        profileName={profileName}
        profilePicture={profilePicture}
        enabledPages={enabledPages}
        barPageKeys={barPageKeys}
        employmentType={employmentType}
        waitingImports={waitingImports}
      />
    </ThemeProvider>,
  );
  return { onOpenPage, onOpenProfile, onSignOut, onSendFeedback };
}

describe("More", () => {
  beforeEach(() => jest.useRealTimers());

  it("Send feedback opens the in-app form, and the build's version shows under Sign out", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { onSendFeedback } = await more();
    await userEvent.setup().press(screen.getByRole("link", { name: "Send feedback" }));
    expect(onSendFeedback).toHaveBeenCalledTimes(1);
    // No email is opened any more (spec 11 Dec 2026).
    expect(openURL).not.toHaveBeenCalled();
    // Jest runs with app.config.ts's version "0.0.0".
    expect(screen.getByTestId("more-version")).toHaveTextContent("Version 0.0.0");
    openURL.mockRestore();
  });

  it("marks the Imports tile with what waits for review, and only while something does", async () => {
    await more(undefined, undefined, undefined, undefined, 2);
    expect(screen.getByText("2 waiting")).toBeOnTheScreen();
    await screen.unmount();
    await more();
    expect(screen.queryByText(/waiting/)).toBeNull();
  });

  it("shows the person's own picture on the Profile row, or its icon without one the app can draw", async () => {
    const picture = "data:image/jpeg;base64,c2F2ZWQ=";
    await more(undefined, "Sam Taylor", undefined, undefined, undefined, picture);
    expect(screen.getByTestId("more-profile-picture-image", HIDDEN).props.source).toEqual({
      uri: picture,
    });
    expect(screen.queryByTestId("more-row-profile-tile", HIDDEN)).toBeNull();
    expect(screen.queryByRole("image", { name: "Sam Taylor" })).toBeNull();
    expect(screen.getByRole("link", { name: "Profile, Sam Taylor" })).toBeOnTheScreen();
    await more(
      undefined,
      "Sam Taylor",
      undefined,
      undefined,
      undefined,
      "https://example.invalid/me.png",
    );
    expect(screen.getByTestId("more-row-profile-tile", HIDDEN)).toBeTruthy();
  });

  it("lists web's drawer groups and pages in order, then the footer rows, then Sign out", async () => {
    await more();
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      "Savings and retirement",
      "Debt and borrowing",
      // Every group has a heading, the last one too (device check).
      "Accounts, settings and tools",
    ]);
    expect(screen.getAllByRole("link").map((row) => stringProp(row, "testID"))).toEqual([
      "more-row-profile",
      // Savings is a default tab (12 Dec 2026), so its group shows Pension and Retirement.
      "more-row-pension",
      "more-row-retirement",
      "more-row-debt",
      "more-row-mortgage",
      // Accounts leads the footer: shared data, not a page group (owner, 12 Dec 2026).
      "more-row-accounts",
      "more-row-tools",
      // Money guides: public reading, so no rollout flag (web's drawer row).
      "more-row-learn",
      "more-row-moneyHelp",
      // Add or remove features and Connect AI are in Settings (owner, 23 Dec 2026).
      "more-row-settings",
      // The phone's own Imports, where web has none: Connect AI's "Review imports" opens it too.
      "more-row-imports",
      // Web's avatar menu and footer have it too.
      "more-send-feedback",
      // The development links at the foot (S5: moved from Home; Jest runs as a development build).
      "dev-link-engine-check",
      "dev-link-gallery",
      "dev-link-sign-in-check",
    ]);
    expect(screen.getByRole("link", { name: "Profile" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Cards and loans" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    // Opt-in per person: off with nothing stored (pageSwitches.ts).
    expect(screen.queryByText("Self Assessment")).toBeNull();
  });

  it("holds the colour theme switch after the Settings tiles, before Send feedback", async () => {
    // Moved from the header, whose strip over the page held only it here (12 December 2026).
    await more();
    // Not `accessible` itself (as OptionList), which would make one element of it on iOS: by id.
    const group = screen.getByTestId("more-theme");
    expect([group.props.accessibilityRole, group.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Colour theme",
    ]);
    const order = screen
      .getAllByTestId(/^(more-row-learn|more-theme|more-send-feedback)$/)
      .map((node) => stringProp(node, "testID"));
    expect(order).toEqual(["more-row-learn", "more-theme", "more-send-feedback"]);
    expect(screen.getAllByRole("radio").map((r) => stringProp(r, "accessibilityLabel"))).toEqual([
      "System theme",
      "Light theme",
      "Dark theme",
    ]);
  });

  it("shows the person's name on the top Profile row and opens Profile when pressed", async () => {
    const { onOpenProfile } = await more(undefined, "Sam Taylor");
    await userEvent.setup().press(screen.getByRole("link", { name: "Profile, Sam Taylor" }));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it("with only Self Assessment switched on, it stands alone; Work log and invoicing follow their own switch", async () => {
    const { onOpenPage } = await more(
      ["savings", "pension", "debt", "mortgage", "tax"],
      undefined,
      undefined,
      "self-employed",
    );
    // Self Assessment is Pay's only row, so it stands alone with no Pay heading.
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      "Savings and retirement",
      "Debt and borrowing",
      "Accounts, settings and tools",
    ]);
    // Owner ruling 16 Dec 2026: the invoicing switch alone decides, not the main work or Self
    // Assessment.
    expect(screen.queryByRole("link", { name: "Work log and invoicing" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Self Assessment" }));
    expect(onOpenPage.mock.calls).toEqual([["tax"]]);
  });

  it("shows Work log and invoicing when its switch is on, whatever the main work", async () => {
    // With Self Assessment on too, Pay holds both rows under its heading.
    const { onOpenPage } = await more(
      ["savings", "pension", "debt", "mortgage", "tax", "invoicing"],
      undefined,
      undefined,
      "employed",
    );
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      "Income",
      "Savings and retirement",
      "Debt and borrowing",
      "Accounts, settings and tools",
    ]);
    await userEvent.setup().press(screen.getByRole("link", { name: "Work log and invoicing" }));
    expect(onOpenPage.mock.calls).toEqual([["invoicing"]]);

    // With Self Assessment off, it is the only row in Pay, so it stands alone with no heading.
    await screen.unmount();
    await more(
      ["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"],
      undefined,
      undefined,
      "employed",
    );
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).not.toContain(
      "Income",
    );
    expect(screen.getByRole("link", { name: "Work log and invoicing" })).toBeTruthy();
  });

  it("drops switched-off pages, and a group left with one page becomes its row", async () => {
    const { onOpenPage } = await more(["savings", "debt"]);
    expect(screen.getAllByRole("header").map((h) => stringProp(h, "children"))).toEqual([
      "Accounts, settings and tools",
    ]);
    expect(screen.queryByRole("link", { name: "Pension" })).toBeNull();
    // Debt and borrowing collapses under the group's name and opens Cards and loans.
    await userEvent.setup().press(screen.getByRole("link", { name: "Debt and borrowing" }));
    expect(onOpenPage.mock.calls).toEqual([["debt"]]);
  });

  it("drops pages currently on the bar, lists replaced defaults, and hides the card if none left", async () => {
    const { onOpenPage } = await more(undefined, null, new Set(["debt", "pension", "mortgage"]));
    expect(screen.getByRole("link", { name: "Accounts" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Budget" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Income" })).toBeOnTheScreen();
    expect(screen.queryByRole("link", { name: "Cards and loans" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Pension" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Mortgage" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: "Income" }));
    expect(onOpenPage.mock.calls).toEqual([["takeHome"]]);

    await more(["savings", "mortgage"], null, new Set(["savings", "takeHome", "mortgage"]));
    expect(screen.queryByTestId("more-groups")).toBeNull();
  });

  it("opens a page by its key, and Sign out asks through onSignOut", async () => {
    const { onOpenPage, onSignOut } = await more();
    const user = userEvent.setup();
    await user.press(screen.getByRole("link", { name: "Pension" }));
    await user.press(screen.getByRole("link", { name: "Calculators" }));
    await user.press(screen.getByRole("button", { name: "Sign out" }));
    expect(onOpenPage.mock.calls).toEqual([["pension"], ["tools"]]);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  describe("the menu's grouping (A8)", () => {
    afterEach(() => jest.restoreAllMocks());

    it("puts the groups on one card, and the Settings set and Sign out outside it", async () => {
      await more();
      const card = screen.getByTestId("more-groups");
      expect(within(card).getByRole("link", { name: "Pension" })).toBeOnTheScreen();
      expect(within(card).queryByRole("link", { name: "Settings" })).toBeNull();
      expect(within(card).queryByRole("button", { name: "Sign out" })).toBeNull();
      const grid = screen.getByTestId("more-footer-grid");
      expect(
        within(grid)
          .getAllByRole("link")
          .map((tile) => stringProp(tile, "testID")),
      ).toEqual([
        "more-row-accounts",
        "more-row-tools",
        "more-row-learn",
        "more-row-moneyHelp",
        "more-row-settings",
        "more-row-imports",
      ]);
      expect(within(grid).queryByRole("button", { name: "Sign out" })).toBeNull();
    });

    it("draws every row icon as a 24 point stamp, teal for pages and neutral for Sign out", async () => {
      atTextScale(1);
      await more();
      for (const id of ["more-row-pension", "more-row-settings", "more-sign-out"]) {
        const tile = screen.getByTestId(`${id}-tile`, HIDDEN);
        expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 24, height: 24 });
      }
    });

    it("sizes the tiles for two columns at the normal text size and grows them with the text", async () => {
      atTextScale(1);
      await more();
      // Web's 8.5rem: 136 points at 100%, so two fit in a 390 point phone's 358 points of room.
      expect(StyleSheet.flatten(screen.getByTestId("more-row-tools").props.style)).toMatchObject({
        flexBasis: 136,
        flexGrow: 1,
      });
      jest.restoreAllMocks();
      atTextScale(2);
      await more();
      // At 200%, 272 points: one column, as web's rem drops to one sooner.
      expect(
        StyleSheet.flatten(screen.getAllByTestId("more-row-tools").at(-1)?.props.style),
      ).toMatchObject({ flexBasis: 272 });
    });

    it("More rows break only between words (wholeWords)", async () => {
      await more();
      await expectWholeWords(() => screen.getByText("Cards and loans"), 0.875);
      await expectWholeWords(() => screen.getByText("Sign out"), 0.875);
    });

    it("footer tiles pass wholeWords to Text", async () => {
      const textModule = jest.requireActual<typeof import("../../components/Text/Text")>(
        "../../components/Text/Text",
      );
      const textSpy = jest.spyOn(textModule, "Text");
      await more();
      for (const label of ["Settings", "Calculators"]) {
        const call = textSpy.mock.calls.find(([props]) => props.children === label);
        expect(call?.[0].wholeWords).toBe(true);
      }
      textSpy.mockRestore();
    });
  });
});
