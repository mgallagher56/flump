import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OwnPensionDetails } from "./OwnPensionDetails";
import type { OwnPensionDetailsProps } from "./OwnPensionDetails";
import { ownPensionDetailsStates } from "./OwnPensionDetails.states";

const ui = (props: OwnPensionDetailsProps) => (
  <ThemeProvider scheme="light">
    <OwnPensionDetails {...props} />
  </ThemeProvider>
);

describe("OwnPensionDetails", () => {
  it("shows the pots, then the income, with nothing about an employer", async () => {
    await render(ui({ ...ownPensionDetailsStates.saved, children: <Text>The pots</Text> }));
    expect(screen.getByRole("header", { name: "Your pots" })).toBeOnTheScreen();
    expect(screen.getByText("The pots")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Your income" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Income before tax, £60,000 a year")).toBeOnTheScreen();
    expect(screen.queryByText(/employer|salary sacrifice/i)).toBeNull();
    expect(screen.queryByTestId("own-pension-details-percent-note")).toBeNull();
  });

  it("opens the income sheet and Self Assessment", async () => {
    const onEditIncome = jest.fn();
    const onOpenSelfAssessment = jest.fn();
    await render(ui({ ...ownPensionDetailsStates.saved, onEditIncome, onOpenSelfAssessment }));
    await fireEvent.press(screen.getByRole("link", { name: "Edit your income" }));
    await fireEvent.press(screen.getByRole("link", { name: "Open Self Assessment" }));
    expect(onEditIncome).toHaveBeenCalledTimes(1);
    expect(onOpenSelfAssessment).toHaveBeenCalledTimes(1);
  });

  it("no income reads Not set, never £0, and a saved rate is said to be left out", async () => {
    const { rerender } = await render(ui(ownPensionDetailsStates.noIncome));
    expect(screen.getByLabelText("Income before tax, Not set")).toBeOnTheScreen();
    await rerender(ui(ownPensionDetailsStates.withPercent));
    expect(
      screen.getByText(/The 5% contribution in your profile is left out here/),
    ).toBeOnTheScreen();
  });

  it("holds at double text", async () => {
    await expectHoldsAtDoubleText(<OwnPensionDetails {...ownPensionDetailsStates.withPercent} />);
  });
});
