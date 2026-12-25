import { NEXT_YEARS } from "@flump/copy/nextFewYears";
import { render, screen, userEvent } from "@testing-library/react-native";
import { PLAN_ID } from "../../data/savedPlansTestData";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { NextFewYears } from "./NextFewYears";
import type { NextFewYearsProps } from "./NextFewYears";
import { nextFewYearsStates } from "./NextFewYears.states";

const show = async (props: NextFewYearsProps) => {
  const opened = { onOpenPage: jest.fn(), onOpenPlan: jest.fn(), onOpenPlus: jest.fn() };
  await render(
    <ThemeProvider>
      <NextFewYears {...props} {...opened} />
    </ThemeProvider>,
  );
  return opened;
};
const rows = () => screen.getAllByRole("link").map((row) => String(row.props.accessibilityLabel));
const goal = (goalId: string, name: string) => ({
  kind: "goalReached" as const,
  month: "2027-10",
  name,
  basis: "estimate" as const,
  link: { accountId: "savings", goalId },
});

describe("NextFewYears", () => {
  it("lists the dates by year, labels each estimate and opens each row's own page", async () => {
    const { onOpenPage } = await show(nextFewYearsStates.dates);
    expect(screen.getByRole("header", { name: "2027" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: NEXT_YEARS.later })).toBeOnTheScreen();
    expect(rows()).toEqual([
      "April, Car insurance is due.",
      "October, Estimate, New kitchen could be reached.",
      "October, Estimate, Car loan could be paid off.",
      "2045, Estimate, Home mortgage could be paid off.",
    ]);
    expect(screen.queryByText(/£/)).toBeNull();
    for (const row of screen.getAllByRole("link")) {
      await userEvent.setup().press(row);
    }
    expect(onOpenPage.mock.calls).toEqual([["budget"], ["savings"], ["debt"], ["mortgage"]]);
  });

  it("adds a picked plan's changes, each called an illustration", async () => {
    const { onOpenPlan } = await show(nextFewYearsStates.dates);
    expect(screen.queryByText(/in this plan/)).toBeNull();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("next-few-years-plan"));
    await user.press(screen.getByTestId(`next-few-years-plan-option-${PLAN_ID}`));
    await user.press(
      screen.getByRole("link", {
        name: "February, Illustration, Sofa is in this plan for this month only.",
      }),
    );
    expect(onOpenPlan).toHaveBeenCalledWith(PLAN_ID);
  });

  it("leaves out a closed area's dates, and says nothing of closed goals that did not load", async () => {
    await show({ ...nextFewYearsStates.goalsFailed, closed: ["savingsGoals", "mortgage"] });
    expect(rows()).toEqual([
      "April, Car insurance is due.",
      "October, Estimate, Car loan could be paid off.",
    ]);
    expect(screen.queryByText(NEXT_YEARS.goalsFailed)).toBeNull();
  });

  it("gives two goals on one account in one month a row each", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const rows = [goal("g1", "Car"), goal("g2", "Holiday")];
    await show({
      ...nextFewYearsStates.dates,
      facts: { thisMonth: "2026-12", rows, debtNotes: [] },
    });
    const ids = screen.getAllByRole("link").map((row) => String(row.props.testID));
    expect(new Set(ids).size).toBe(2);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("says when the goals did not load", async () => {
    await show(nextFewYearsStates.goalsFailed);
    expect(screen.getByText(NEXT_YEARS.goalsFailed)).toBeOnTheScreen();
  });

  it("without Flump Plus shows the one line and link, and no date or picker", async () => {
    const { onOpenPlus } = await show(nextFewYearsStates.needsPlus);
    expect(screen.getByText(NEXT_YEARS.plus)).toBeOnTheScreen();
    expect(screen.queryByText(/\d/)).toBeNull();
    expect(screen.queryByTestId("next-few-years-plan")).toBeNull();
    await userEvent.setup().press(screen.getByRole("link", { name: NEXT_YEARS.plusLink }));
    expect(onOpenPlus).toHaveBeenCalledTimes(1);
  });

  it("says when there is nothing to list", async () => {
    await show(nextFewYearsStates.empty);
    expect(screen.getByText(NEXT_YEARS.emptyTitle)).toBeOnTheScreen();
    expect(screen.queryByText(NEXT_YEARS.assumptions)).toBeNull();
  });
});
