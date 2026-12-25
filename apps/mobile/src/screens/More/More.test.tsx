import { render, screen, userEvent, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { Dimensions, Linking, StyleSheet } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { More } from "./More";
import { tileColumns } from "./More.styles";

jest.mock("expo-router", () => {
  return { Link: ({ children }: { children: unknown }) => children };
});

const HIDDEN = { includeHiddenElements: true } as const;

const atTextScale = (fontScale: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });

async function more(
  props: Omit<ComponentProps<typeof More>, "onOpenPage" | "onSignOut" | "onSendFeedback"> = {},
) {
  const onOpenPage = jest.fn();
  const onSignOut = jest.fn();
  const onSendFeedback = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <More
        onOpenPage={onOpenPage}
        onSignOut={onSignOut}
        onSendFeedback={onSendFeedback}
        {...props}
      />
    </ThemeProvider>,
  );
  return { onOpenPage, onSignOut, onSendFeedback };
}

const headings = () => screen.getAllByRole("header").map((h) => stringProp(h, "children"));

const tilesOf = (group: string) =>
  within(screen.getByTestId(`more-group-${group}`))
    .getAllByRole("link")
    .map((tile) => stringProp(tile, "testID"));

describe("More", () => {
  beforeEach(() => {
    jest.useRealTimers();
    atTextScale(1);
  });
  afterEach(() => jest.restoreAllMocks());

  it("lists every page in its area, the ones on the tab bar included", async () => {
    await more();
    expect(headings()).toEqual([
      "Everyday",
      "Savings and retirement",
      "Debt and borrowing",
      "Tools and guides",
      "Your account",
    ]);
    expect(tilesOf("everyday")).toEqual([
      "more-row-home",
      "more-row-accounts",
      "more-row-budget",
      "more-row-takeHome",
    ]);
    expect(tilesOf("savingsAndPension")).toEqual([
      "more-row-savings",
      "more-row-pension",
      "more-row-retirement",
    ]);
    expect(tilesOf("borrowing")).toEqual([
      "more-row-debt",
      "more-row-mortgage",
      "more-row-mortgage-estimates",
    ]);
    expect(tilesOf("toolsAndGuides")).toEqual([
      "more-row-tools",
      "more-row-learn",
      "more-row-moneyHelp",
    ]);
    // The phone's own Imports, where web has none: Connect AI's "Review imports" opens it too.
    expect(tilesOf("yourAccount")).toEqual([
      "more-row-profile",
      "more-row-settings",
      "more-row-imports",
    ]);
    // Opt-in per person: off with nothing stored (pageSwitches.ts).
    expect(screen.queryByText("Self Assessment")).toBeNull();
  });

  it("keeps the theme switch, Send feedback and Sign out under the grid, in that order", async () => {
    await more();
    // Not `accessible` itself (as OptionList), which would make one element of it on iOS: by id.
    const theme = screen.getByTestId("more-theme");
    expect([theme.props.accessibilityRole, theme.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Colour theme",
    ]);
    const foot = ["more-row-imports", "more-theme", "more-send-feedback", "more-sign-out"];
    expect(
      screen
        .getAllByTestId(new RegExp(`^(${foot.join("|")})$`))
        .map((node) => stringProp(node, "testID")),
    ).toEqual(foot);
  });

  it("Send feedback opens the in-app form, and the build's version shows under Sign out", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const { onSendFeedback } = await more();
    await userEvent.setup().press(screen.getByRole("link", { name: "Send feedback" }));
    expect(onSendFeedback).toHaveBeenCalledTimes(1);
    // No email is opened any more (spec 11 Dec 2026).
    expect(openURL).not.toHaveBeenCalled();
    // Jest has no app config, so this is appVersion's fallback.
    expect(screen.getByTestId("more-version")).toHaveTextContent("Version 0.0.0");
  });

  it("marks the Imports tile with what waits for review, and only while something does", async () => {
    await more({ waitingImports: 2 });
    expect(within(screen.getByTestId("more-row-imports")).getByText("2 waiting")).toBeOnTheScreen();
    expect(screen.getAllByText(/waiting/)).toHaveLength(1);
    await screen.unmount();
    await more();
    expect(screen.queryByText(/waiting/)).toBeNull();
  });

  it("shows the person's own picture on the Profile tile, or its icon without one the app can draw", async () => {
    const profilePicture = "data:image/jpeg;base64,c2F2ZWQ=";
    await more({ profileName: "Sam Taylor", profilePicture });
    expect(screen.getByTestId("more-profile-picture-image", HIDDEN).props.source).toEqual({
      uri: profilePicture,
    });
    expect(screen.queryByTestId("more-row-profile-tile", HIDDEN)).toBeNull();
    expect(screen.queryByRole("image", { name: "Sam Taylor" })).toBeNull();
    expect(screen.getByRole("link", { name: "Profile" })).toBeOnTheScreen();
    await screen.unmount();
    await more({
      profileName: "Sam Taylor",
      profilePicture: "https://example.invalid/me.png",
    });
    expect(screen.queryByTestId("more-profile-picture", HIDDEN)).toBeNull();
    expect(screen.getByTestId("more-row-profile-tile", HIDDEN)).toBeTruthy();
  });

  it("tags Profile for a person on Flump Plus, and for nobody else", async () => {
    await more({ hasPlusLook: true });
    expect(screen.getByRole("link", { name: "Profile, Plus" })).toBeOnTheScreen();
    expect(screen.getByTestId("more-plus-tag")).toHaveTextContent("Plus");
    await screen.unmount();
    await more();
    expect(screen.getByRole("link", { name: "Profile" })).toBeOnTheScreen();
    expect(screen.queryByTestId("more-plus-tag")).toBeNull();
  });

  it("opens a page by its key, and Sign out asks through onSignOut", async () => {
    const { onOpenPage, onSignOut } = await more();
    const user = userEvent.setup();
    for (const name of ["Home", "Pension", "Calculators", "Profile"]) {
      await user.press(screen.getByRole("link", { name }));
    }
    await user.press(screen.getByRole("button", { name: "Sign out" }));
    expect(onOpenPage.mock.calls).toEqual([["home"], ["pension"], ["tools"], ["profile"]]);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("groups Income's pages once there is more than one, each on its own switch", async () => {
    const { onOpenPage } = await more({ enabledPages: ["debt", "tax", "invoicing"] });
    expect(headings()).toContain("Income");
    expect(tilesOf("taxAndPay")).toEqual([
      "more-row-takeHome",
      "more-row-tax",
      "more-row-invoicing",
    ]);
    await userEvent.setup().press(screen.getByRole("link", { name: "Work log and invoicing" }));
    expect(onOpenPage.mock.calls).toEqual([["invoicing"]]);
  });

  it("drops switched-off pages, and moves an area left with one page to Everyday", async () => {
    await more({ enabledPages: ["savings", "debt"] });
    expect(screen.queryByRole("link", { name: "Pension" })).toBeNull();
    expect(screen.queryByTestId("more-group-savingsAndPension")).toBeNull();
    expect(tilesOf("everyday")).toContain("more-row-savings");
  });

  it("leaves out a page not open yet, and says nothing of coming soon", async () => {
    await more({ features: ["pay", "budget"] });
    expect(tilesOf("everyday")).toEqual(["more-row-home", "more-row-budget", "more-row-takeHome"]);
    expect(screen.queryByTestId("more-row-pension")).toBeNull();
    expect(screen.queryByTestId("more-row-tools")).toBeNull();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
  });

  it("outside the UK leaves out the UK guides", async () => {
    await more({ country: "IE" });
    expect(screen.queryByRole("link", { name: "Money guides" })).toBeNull();
  });

  it.each([
    // The room inside the page's gutters, the text scale, the tiles in a row.
    [288, 1, 2],
    [343, 1, 3],
    [358, 1, 3],
    [358, 1.5, 2],
    [358, 2, 1],
    [90, 1, 1],
  ])("fits %i points at text scale %d with %i to a row", (width, scale, columns) => {
    expect(tileColumns(width, scale)).toBe(columns);
  });

  it("puts one tile to a row at twice the text size", async () => {
    atTextScale(2);
    await more();
    expect(StyleSheet.flatten(screen.getByTestId("more-row-tools").props.style)).toMatchObject({
      width: "100%",
    });
  });

  it("draws the pages as 40 point stamps and hides them from screen readers", async () => {
    await more();
    expect(screen.queryByTestId("more-row-pension-tile")).toBeNull();
    const stamp = screen.getByTestId("more-row-pension-tile", HIDDEN);
    expect(StyleSheet.flatten(stamp.props.style)).toMatchObject({ width: 40, height: 40 });
  });

  it("breaks names only between words, at the largest iPhone text", async () => {
    // A tile's name is already the smallest size, so it may step down only past 200%.
    atTextScale(3);
    await more();
    await expectWholeWords(() => screen.getByText("Cards and loans"), 2 / 3);
  });
});
