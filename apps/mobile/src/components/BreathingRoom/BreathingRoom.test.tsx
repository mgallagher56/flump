import { render, screen, userEvent } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { createElement } from "react";
import { memorySectionOpenStore } from "../../device/sectionOpen";
import type { SectionOpenStore } from "../../device/sectionOpen";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { BreathingRoom } from "./BreathingRoom";
import type { BreathingRoomProps } from "./BreathingRoom";
import { breathingRoomStates } from "./BreathingRoom.states";

const HIDDEN = { includeHiddenElements: true } as const;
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
