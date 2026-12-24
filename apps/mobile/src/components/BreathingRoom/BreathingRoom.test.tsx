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

  it("open: the saved figure in words, and no line saying where it comes from", async () => {
    await drawOpen(breathingRoomStates.renter);
    // 5.08 months is 5.1 to one decimal place, nearest half 5: "About 5 months" (the engine's wording).
    expect(screen.getByLabelText("Breathing room, About 5 months")).toBeOnTheScreen();
    expect(screen.queryByText(/From your savings of/)).toBeNull();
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
  });

  it.each([
    ["open", true],
    ["closed", false],
  ])("%s, the i explains the figure and links to the savings accounts", async (_n, opened) => {
    const onViewSavings = jest.fn();
    await draw(
      { ...breathingRoomStates.renter, onViewSavings },
      memorySectionOpenStore({ "budget.money-lasts": opened }),
    );
    const user = userEvent.setup();
    expect(screen.queryByRole("link", { name: "View your savings accounts" })).toBeNull();
    await user.press(screen.getByTestId("breathing-room-working-trigger"));
    await user.press(screen.getByRole("link", { name: "View your savings accounts" }));
    expect(onViewSavings).toHaveBeenCalledTimes(1);
  });

  it("the pencil opens what it counts, and is not there where nothing can be changed", async () => {
    const onEditChoices = jest.fn();
    const shown = await draw({ ...breathingRoomStates.renter, onEditChoices });
    await userEvent.setup().press(screen.getByRole("button", { name: "Edit breathing room" }));
    expect(onEditChoices).toHaveBeenCalledTimes(1);
    await shown.unmount();
    await draw(breathingRoomStates.offline);
    expect(screen.queryByRole("button", { name: "Edit breathing room" })).toBeNull();
  });

  it("a link opens it for this visit and leaves what the person chose", async () => {
    const store = memorySectionOpenStore();
    await draw({ ...breathingRoomStates.renter, showRequest: "breathing-room" }, store);
    expect(screen.getByLabelText("Breathing room, About 5 months")).toBeOnTheScreen();
    expect(store.read("budget.money-lasts")).not.toBe(true);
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
