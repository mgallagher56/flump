import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IncomeComparisonSharing } from "./IncomeComparisonSharing";
import type { IncomeComparisonSharingProps } from "./IncomeComparisonSharing";
import { incomeComparisonSharingStates as states } from "./IncomeComparisonSharing.states";

const show = (props: IncomeComparisonSharingProps) =>
  render(
    <ThemeProvider scheme="light">
      <IncomeComparisonSharing {...props} />
    </ThemeProvider>,
  );
const toggle = () =>
  screen.getByRole("switch", { name: "Compare my income for the Child Benefit charge" });

describe("IncomeComparisonSharing (E34 C6)", () => {
  it("off: says what the other member can learn before it is switched on, and hands on the new choice", async () => {
    const onShareChange = jest.fn();
    await show({ ...states.off, onShareChange });
    expect(toggle()).toHaveProp("accessibilityState", {
      checked: false,
      busy: false,
      disabled: false,
    });
    expect(
      screen.getByText(/they could narrow yours down by changing their own saved salary/),
    ).toBeOnTheScreen();
    expect(screen.getByText(/never the figures you try in this calculator/)).toBeOnTheScreen();
    await fireEvent.press(toggle());
    expect(onShareChange).toHaveBeenCalledTimes(1);
    expect(onShareChange).toHaveBeenCalledWith(true);
  });

  it("on: switches off again", async () => {
    const onShareChange = jest.fn();
    await show({ ...states.on, onShareChange });
    await fireEvent.press(toggle());
    expect(onShareChange).toHaveBeenCalledWith(false);
  });

  it("saving: busy, and a press does nothing", async () => {
    const onShareChange = jest.fn();
    await show({ ...states.saving, onShareChange });
    expect(toggle()).toHaveProp("accessibilityState", {
      checked: false,
      busy: true,
      disabled: false,
    });
    await fireEvent.press(toggle());
    expect(onShareChange).not.toHaveBeenCalled();
  });

  it("failed: says nothing has changed", async () => {
    await show(states.failed);
    expect(screen.getByTestId("income-comparison-sharing-error")).toHaveTextContent(
      "We could not change this. Nothing has changed. Try again.",
    );
  });

  it("unconfirmed: does not claim that nothing has changed", async () => {
    await show(states.unconfirmed);
    expect(screen.getByTestId("income-comparison-sharing-error")).toHaveTextContent(
      "We could not check whether this changed. Try again.",
    );
  });
});
