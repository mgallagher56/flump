import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HousingRoomDetails } from "./HousingRoomDetails";
import type { HousingRoomDetailsProps } from "./HousingRoomDetails";
import { housingRoomDetailsStates } from "./HousingRoomDetails.states";

const draw = (props: HousingRoomDetailsProps) =>
  render(
    <ThemeProvider scheme="light">
      <HousingRoomDetails {...props} />
    </ThemeProvider>,
  );

describe("HousingRoomDetails", () => {
  it("web's heading, both switches with their amounts, and the rent as a plain fact", async () => {
    await draw(housingRoomDetailsStates.renter);
    expect(screen.getByRole("header", { name: "Your details" })).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Choose whether to subtract your planned savings or other spending from the figure above.",
      ),
    ).toBeOnTheScreen();
    // Each switch's name carries its amount, so the label and figure are read as one.
    expect(
      screen.getByRole("switch", { name: "Subtract planned savings, £300 a month" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("switch", { name: "Subtract other spending, £340 a month" }),
    ).not.toBeChecked();
    expect(screen.getByText("£300 a month", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("£340 a month", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText("Current rent, £950 a month")).toBeOnTheScreen();
  });

  it("each switch calls back with its new state, and shows the state it is given", async () => {
    const onIncludeSavingsChange = jest.fn();
    const onIncludeOtherSpendingChange = jest.fn();
    await draw({
      ...housingRoomDetailsStates.savingsOn,
      onIncludeSavingsChange,
      onIncludeOtherSpendingChange,
    });
    expect(screen.getByRole("switch", { name: /^Subtract planned savings, / })).toBeChecked();
    await userEvent
      .setup()
      .press(screen.getByRole("switch", { name: /^Subtract planned savings, / }));
    expect(onIncludeSavingsChange).toHaveBeenLastCalledWith(false);
    await userEvent
      .setup()
      .press(screen.getByRole("switch", { name: /^Subtract other spending, / }));
    expect(onIncludeOtherSpendingChange).toHaveBeenLastCalledWith(true);
  });

  it("a joint mortgage payment says it is your share", async () => {
    await draw(housingRoomDetailsStates.sharedMortgage);
    expect(
      screen.getByLabelText("Current mortgage payment, £700 a month, your share"),
    ).toBeOnTheScreen();
  });

  it("an estimated mortgage payment says (estimate); none saved shows no fact", async () => {
    await draw(housingRoomDetailsStates.estimatedMortgage);
    expect(
      screen.getByLabelText("Current mortgage payment, £1,250 a month (estimate)"),
    ).toBeOnTheScreen();
    await draw(housingRoomDetailsStates.noHousing);
    expect(screen.queryByTestId("housing-room-details-housing")).toBeNull();
  });

  it("its buttons are at least 48 by 48 points", async () => {
    await draw(housingRoomDetailsStates.missing);
    for (const name of ["Open Income", "Open Budget"]) {
      const style = StyleSheet.flatten(screen.getByRole("button", { name }).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(48);
      expect(style.minWidth).toBeGreaterThanOrEqual(48);
    }
  });

  it("no figure: the sentence says Income, and its buttons open Income and Budget (ruling 3)", async () => {
    const onOpenPay = jest.fn();
    const onOpenBudget = jest.fn();
    await draw({ ...housingRoomDetailsStates.missing, onOpenPay, onOpenBudget });
    expect(
      screen.getByText(
        "Add your salary in Income and your essentials in Budget to see what your figures leave each month before housing.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("switch")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Open Income" }));
    expect(onOpenPay).toHaveBeenCalledTimes(1);
    expect(onOpenBudget).not.toHaveBeenCalled();
    await userEvent.setup().press(screen.getByRole("button", { name: "Open Budget" }));
    expect(onOpenBudget).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(housingRoomDetailsStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<HousingRoomDetails {...props} />);
  });
});
