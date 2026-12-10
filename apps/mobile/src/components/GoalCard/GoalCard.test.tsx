import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { GoalCard } from "./GoalCard";
import type { GoalCardProps } from "./GoalCard";
import { goalCardStates } from "./GoalCard.states";

const draw = (props: GoalCardProps) =>
  render(
    <ThemeProvider scheme="light">
      <GoalCard {...props} />
    </ThemeProvider>,
  );

describe("GoalCard", () => {
  it("shows the account, the goal, how much is saved and the engine's lines", async () => {
    await draw(goalCardStates.saving);
    expect(screen.getByRole("link", { name: "Open Easy access savings" })).toBeOnTheScreen();
    expect(screen.getByTestId("goal-card-title")).toHaveTextContent("Holiday");
    expect(screen.getByTestId("goal-card-progress")).toHaveTextContent("£1,200 of £3,000 saved.");
    for (const line of goalCardStates.saving.lines) {
      expect(screen.getByText(line)).toBeOnTheScreen();
    }
  });

  it("the bar is named by the goal and read with its saved line and share", async () => {
    await draw(goalCardStates.saving);
    const bar = screen.getByTestId("goal-card-bar");
    expect(bar.props.accessibilityRole).toBe("progressbar");
    expect(bar.props.accessibilityLabel).toBe("Holiday");
    expect(bar.props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 40,
      text: "£1,200 of £3,000 saved.",
    });
  });

  it("keeps the bar's share between 0 and 100", async () => {
    await draw({ ...goalCardStates.saving, percent: 140 });
    expect(screen.getByTestId("goal-card-bar").props.accessibilityValue.now).toBe(100);
  });

  it("without an amount there is no bar and no saved line", async () => {
    await draw(goalCardStates.noAmount);
    expect(screen.queryByTestId("goal-card-bar")).toBeNull();
    expect(screen.queryByTestId("goal-card-progress")).toBeNull();
    expect(screen.getByText("Set an amount to see how long it could take.")).toBeOnTheScreen();
  });

  it("names Change and Remove by the goal, and each calls its own handler", async () => {
    const onChange = jest.fn();
    const onRemove = jest.fn();
    const onOpenAccount = jest.fn();
    await draw({ ...goalCardStates.saving, onChange, onRemove, onOpenAccount });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Change Holiday" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onRemove).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Remove Holiday" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole("link", { name: "Open Easy access savings" }));
    expect(onOpenAccount).toHaveBeenCalledTimes(1);
  });

  it("a running save turns both buttons off", async () => {
    await draw({ ...goalCardStates.saving, disabled: true });
    expect(screen.getByRole("button", { name: "Change Holiday" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove Holiday" })).toBeDisabled();
  });

  it("offline it offers no change and names the account as text", async () => {
    await draw(goalCardStates.offline);
    expect(screen.queryByRole("button", { name: "Change Holiday" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Holiday" })).toBeNull();
    expect(screen.getByTestId("goal-card-account")).toHaveTextContent("Easy access savings");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each(Object.entries(goalCardStates))("%s holds at double text size", async (_name, props) => {
    await expectHoldsAtDoubleText(<GoalCard {...props} />);
  });
});
