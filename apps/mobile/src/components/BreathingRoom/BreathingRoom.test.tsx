import { render, screen, userEvent } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { createElement } from "react";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import {
  NARROW_PAGE_LAYOUT,
  pageLayoutFor,
  PageLayoutContext,
  usePageLayout,
} from "../../theme/pageColumn";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { BreathingRoom } from "./BreathingRoom";
import type { BreathingRoomProps } from "./BreathingRoom";
import { breathingRoomStates } from "./BreathingRoom.states";

const HIDDEN = { includeHiddenElements: true } as const;

/** Says whether the what-if under the row is told its page is wide. */
function WhatIfProbe() {
  return <Text testID="what-if-probe">{String(usePageLayout().wide)}</Text>;
}
const TITLE = "How long your money lasts";

const wrap = (ui: ReactElement, store: SectionOpenStore) => (
  <ThemeProvider scheme="light">
    <SectionOpenProvider store={store}>{ui}</SectionOpenProvider>
  </ThemeProvider>
);

const draw = (props: BreathingRoomProps, store = memorySectionOpenStore()) =>
  render(wrap(<BreathingRoom {...props} />, store));

/** Opened, as the person would: the section starts closed. */
function drawOpen(props: BreathingRoomProps) {
  return draw(props, memorySectionOpenStore({ "budget.money-lasts": true }));
}

const breathingRow = () => viewStyle(screen.getByTestId("breathing-room-row").props.style);

describe("BreathingRoom", () => {
  it("starts closed to a summary that still says the saved figure", async () => {
    await draw(breathingRoomStates.renter);
    const toggle = screen.getByRole("button", { name: TITLE });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    // 5.08 months: the engine's phrase is "about 5 months" (nearest half under a year).
    expect(toggle.props.accessibilityHint).toBe("Breathing room: about 5 months.");
    expect(screen.queryByLabelText("Breathing room, About 5 months")).toBeNull();
    expect(screen.queryByRole("button", { name: "Show what counts" })).toBeNull();
  });

  it("with no saved figure, the closed summary says what to add, never 0 months", async () => {
    await draw(breathingRoomStates.notSet);
    expect(screen.getByRole("button", { name: TITLE }).props.accessibilityHint).toBe(
      "Add your essential spending to see your Breathing room.",
    );
  });

  it("opens on a press, is remembered on this phone, and opens so on the next visit", async () => {
    const store = memorySectionOpenStore();
    const first = await draw(breathingRoomStates.renter, store);
    await userEvent.setup().press(screen.getByRole("button", { name: TITLE }));
    expect(screen.getByLabelText("Breathing room, About 5 months")).toBeOnTheScreen();
    expect(store.read("budget.money-lasts")).toBe(true);
    await first.unmount();
    await draw(breathingRoomStates.renter, store);
    expect(screen.getByRole("button", { name: TITLE }).props.accessibilityState).toMatchObject({
      expanded: true,
    });
  });

  it("open: the saved figure in words with where it comes from", async () => {
    await drawOpen(breathingRoomStates.renter);
    // 5.08 months is 5.1 to one decimal place, nearest half 5: "About 5 months" (the engine's wording).
    expect(screen.getByLabelText("Breathing room, About 5 months")).toBeOnTheScreen();
    expect(
      screen.getByText("From your savings of £8,200 and essentials of £1,615 a month."),
    ).toBeOnTheScreen();
  });

  it("from a year, the whole months round down (D9): the device check's 16.5 is 1 year 4 months", async () => {
    // 21,000 / 1,275 = 16.47, stored as 16.5: 16 whole months, never 17 (rounded up twice).
    await drawOpen({
      ...breathingRoomStates.renter,
      figure: { months: 16.5, liquidCash: 21_000, monthlyEssentials: 1275 },
    });
    expect(screen.getByLabelText("Breathing room, About 1 year 4 months")).toBeOnTheScreen();
  });

  it("open with no saved figure, says what to add, never 0 months", async () => {
    await drawOpen(breathingRoomStates.notSet);
    expect(screen.getByText("Add your essential spending to see this.")).toBeOnTheScreen();
    expect(screen.queryByText(/0 months/)).toBeNull();
    expect(screen.queryByTestId("breathing-room-source", HIDDEN)).toBeNull();
  });

  it("View your savings accounts opens them", async () => {
    const onViewSavings = jest.fn();
    await drawOpen({ ...breathingRoomStates.renter, onViewSavings });
    await userEvent.setup().press(screen.getByRole("link", { name: "View your savings accounts" }));
    expect(onViewSavings).toHaveBeenCalledTimes(1);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    const open = memorySectionOpenStore({ "budget.money-lasts": true });
    const at = (width: number | null) =>
      wrap(
        <PageLayoutContext.Provider
          value={width === null ? NARROW_PAGE_LAYOUT : pageLayoutFor("wide", width, 40)}
        >
          <BreathingRoom {...breathingRoomStates.renter} whatIf={<WhatIfProbe />} />
        </PageLayoutContext.Provider>,
        open,
      );
    it("puts the result card beside what it counts from 840, web's 28rem then the rest", async () => {
      await render(at(840));
      expect(breathingRow()).toMatchObject({
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 24,
      });
      expect(viewStyle(screen.getByTestId("breathing-room-result").props.style)).toMatchObject({
        width: 448,
        flexShrink: 1,
      });
      expect(viewStyle(screen.getByTestId("breathing-room-basis").props.style)).toMatchObject({
        flex: 1,
      });
      // The what-if is under the row, full width, and told the page is wide so it can split.
      expect(screen.getByTestId("what-if-probe")).toHaveTextContent("true");
    });

    it("on a phone and under 840 the card then what it counts, 12 apart, as today", async () => {
      for (const width of [null, 839]) {
        await render(at(width));
        expect(breathingRow().flexDirection).toBeUndefined();
        expect(breathingRow().gap).toBe(12);
        expect(screen.getByTestId("breathing-room-result").props.style).toBeUndefined();
        expect(
          viewStyle(screen.getByTestId("breathing-room-basis").props.style).flex,
        ).toBeUndefined();
        expect(screen.getByTestId("what-if-probe")).toHaveTextContent("false");
        await screen.unmount();
      }
    });

    it("keeps the open drawer open as the page turns across 840", async () => {
      await render(at(839));
      await userEvent.setup().press(screen.getByRole("button", { name: "Show what counts" }));
      expect(screen.getByLabelText("Easy access savings, £8,200")).toBeOnTheScreen();
      await screen.rerender(at(840));
      expect(breathingRow().flexDirection).toBe("row");
      expect(screen.getByLabelText("Easy access savings, £8,200")).toBeOnTheScreen();
      await screen.rerender(at(839));
      expect(screen.getByLabelText("Easy access savings, £8,200")).toBeOnTheScreen();
    });
  });

  it("the drawer says what each entry counts as, with no switch", async () => {
    await drawOpen(breathingRoomStates.renter);
    expect(screen.getByText("1 account, 2 of 3 spending entries")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Show what counts" }));
    expect(
      screen.getByText(
        "Breathing room is the money in these accounts over the spending marked essential in your budget.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Easy access savings, £8,200")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Rent, Housing, £950 a month, Essential, counted"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Eating out, Expenses, £90 a month, Not counted"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        "Credit card payment, Debt, £60 a month. Debt payments are always counted, Essential, counted",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
  });

  it.each([
    [1.4, "row"],
    [1.5, undefined],
  ])("at %s times text what counts is laid out: %s", async (scale, direction) => {
    // No direction is a column: the balance or status goes under the name, never squeezing it.
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <SectionOpenProvider store={memorySectionOpenStore({ "budget.money-lasts": true })}>
          <BreathingRoom {...breathingRoomStates.renter} />
        </SectionOpenProvider>
      </ThemeProvider>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Show what counts" }));
    for (const line of [
      screen.getByLabelText("Easy access savings, £8,200"),
      screen.getByLabelText("Rent, Housing, £950 a month, Essential, counted"),
    ]) {
      expect(viewStyle(line.props.style).flexDirection).toBe(direction);
    }
  });

  it("a housing row says why it always counts", async () => {
    await drawOpen(breathingRoomStates.housingRow);
    await userEvent.setup().press(screen.getByRole("button", { name: "Show what counts" }));
    expect(
      screen.getByLabelText(
        "Rent, Housing, £950 a month. From your housing details, always counted, Essential, counted",
      ),
    ).toBeOnTheScreen();
  });

  it("Change what is essential in Edit budget opens the editor; offline it is not offered", async () => {
    const onEditEssentials = jest.fn();
    const shown = await drawOpen({ ...breathingRoomStates.renter, onEditEssentials });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Show what counts" }));
    await user.press(
      screen.getByRole("button", { name: "Change what is essential in Edit budget" }),
    );
    expect(onEditEssentials).toHaveBeenCalledTimes(1);
    await shown.unmount();
    await drawOpen(breathingRoomStates.offline);
    await user.press(screen.getByRole("button", { name: "Show what counts" }));
    expect(
      screen.queryByRole("button", { name: "Change what is essential in Edit budget" }),
    ).toBeNull();
  });

  it("with no accounts or spending, says so", async () => {
    await drawOpen(breathingRoomStates.notSet);
    await userEvent.setup().press(screen.getByRole("button", { name: "Show what counts" }));
    expect(screen.getByText("No current, savings or investment accounts yet.")).toBeOnTheScreen();
    expect(screen.getByText("No spending entries yet.")).toBeOnTheScreen();
    expect(screen.getByText("0 accounts, 0 of 0 spending entries")).toBeOnTheScreen();
  });

  it("the what-if sits inside the section, hidden while it is closed", async () => {
    const whatIf = createElement(Text, null, "The runway what-if");
    await draw({ ...breathingRoomStates.renter, whatIf });
    expect(screen.queryByText("The runway what-if")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: TITLE }));
    expect(screen.getByText("The runway what-if")).toBeOnTheScreen();
  });

  it.each(Object.entries(breathingRoomStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<BreathingRoom {...props} />);
  });
});
