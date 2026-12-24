import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OnboardingStepper } from "./OnboardingStepper";
import { onboardingStepperStates as states } from "./OnboardingStepper.states";

describe("OnboardingStepper", () => {
  it("says the step and its name, read as one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OnboardingStepper {...states.third} />
      </ThemeProvider>,
    );
    expect(screen.getByText("Step 3 of 4")).toBeOnTheScreen();
    expect(screen.getByLabelText("Setup progress. Step 3 of 4: Savings")).toBeOnTheScreen();
  });

  it("fills the bar up to the current step; the bar is hidden from screen readers", async () => {
    await render(
      <ThemeProvider scheme="light">
        <OnboardingStepper {...states.third} />
      </ThemeProvider>,
    );
    expect(
      screen.getAllByTestId("onboarding-stepper-segment-filled", { includeHiddenElements: true }),
    ).toHaveLength(3);
    expect(
      screen.getAllByTestId("onboarding-stepper-segment-empty", { includeHiddenElements: true }),
    ).toHaveLength(1);
    const bar = screen.getByTestId("onboarding-stepper-segments", { includeHiddenElements: true });
    expect(bar.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(bar.props.accessibilityElementsHidden).toBe(true);
  });

  it("goes back, and waits while a save is on its way", async () => {
    const onBack = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <OnboardingStepper {...states.third} onBack={onBack} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    await screen.rerender(
      <ThemeProvider scheme="light">
        <OnboardingStepper {...states.third} busy onBack={onBack} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<OnboardingStepper {...props} />);
  });
});
