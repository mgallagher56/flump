import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DatedBudgetLines } from "./DatedBudgetLines";
import { datedBudgetLinesStates } from "./DatedBudgetLines.states";

const draw = (state: keyof typeof datedBudgetLinesStates) =>
  render(
    <ThemeProvider scheme="light">
      <DatedBudgetLines {...datedBudgetLinesStates[state]} />
    </ThemeProvider>,
  );

describe("DatedBudgetLines", () => {
  it("says what changes in each month ahead, then what is left over", async () => {
    await draw("all");
    expect(screen.getByRole("header", { name: "April 2027" })).toBeOnTheScreen();
    expect(screen.getByLabelText("Phone, £20 to £25 a month")).toBeOnTheScreen();
    expect(screen.getByLabelText("Left over that month, £1,025")).toBeOnTheScreen();
    expect(screen.getByLabelText("Nursery, £650 a month is no longer counted")).toBeOnTheScreen();
    expect(screen.getByLabelText("Short that month, £40")).toBeOnTheScreen();
  });

  it("keeps the entries not counted in two closed lists", async () => {
    await draw("all");
    expect(screen.queryByLabelText(/^School clubs, £90/)).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Coming up" }));
    expect(screen.getByLabelText("School clubs, £90, Starts September 2027.")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Ended" }));
    expect(screen.getByLabelText("Gym, £35, Ended October 2026.")).toBeOnTheScreen();
  });

  it("shows nothing for a budget with no dates", async () => {
    await draw("none");
    expect(screen.queryByRole("header")).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<DatedBudgetLines {...datedBudgetLinesStates.all} />);
  });
});
