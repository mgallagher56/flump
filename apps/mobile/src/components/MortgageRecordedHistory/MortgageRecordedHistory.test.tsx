import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageRecordedHistory } from "./MortgageRecordedHistory";
import type { MortgageRecordedHistoryProps } from "./MortgageRecordedHistory";
import { mortgageRecordedHistoryStates as states } from "./MortgageRecordedHistory.states";

const HIDDEN = { includeHiddenElements: true } as const;

async function show(props: MortgageRecordedHistoryProps, open = true) {
  await render(
    <ThemeProvider scheme="light">
      <MortgageRecordedHistory {...props} testID="h" />
    </ThemeProvider>,
  );
  if (open) {
    await userEvent.setup().press(screen.getByTestId("h-toggle"));
  }
}

describe("MortgageRecordedHistory", () => {
  it("starts closed with web's title, its figures hidden, and web's description once open", async () => {
    await show(states.repayment, false);
    expect(screen.getByText("Your recorded balances")).toBeOnTheScreen();
    expect(screen.queryByTestId("h-schedule-difference")).toBeNull();
    expect(screen.getByTestId("h-content", HIDDEN).props.accessibilityElementsHidden).toBe(true);
    // The description takes the line under the title once open, as on every section.
    await userEvent.setup().press(screen.getByTestId("h-toggle"));
    expect(screen.getByTestId("h-description")).toHaveTextContent(
      "Your mortgage balance as recorded each month, beside the schedule, your equity and your savings.",
    );
  });

  it("shows the schedule difference, equity and savings for the latest month", async () => {
    await show(states.repayment);
    // Schedule for April: 100,000 stepped three months at 0.5% a month less £1,000 a month is
    // 98,492.49; recorded 98,600 less that is 107.51, shown in whole pounds as £108 above.
    expect(screen.getByTestId("h-schedule-difference").props.accessibilityLabel).toBe(
      "Difference in April 2026, £108 above the schedule",
    );
    expect(screen.getByTestId("h-schedule")).toHaveTextContent(
      /The schedule starts from your balance recorded in January 2026 and uses today's saved interest rate and monthly payment for every month\./,
    );
    // April: 312,000 saved property value less 98,600 = 213,400.
    expect(screen.getByTestId("h-equity-latest").props.accessibilityLabel).toBe(
      "Equity in April 2026, £213,400",
    );
    // March: 2,000 (carried) + 101,000 = 103,000, at or above the 99,400 carried balance; not
    // every balance is recorded in March, and no later month has them all.
    expect(screen.getByTestId("h-savings")).toHaveTextContent(
      /Your savings first reached your mortgage balance in March 2026, a month where not every balance was recorded\./,
    );
    // April: 2,400 + 101,000 (carried) = 103,400.
    expect(screen.getByTestId("h-savings-latest").props.accessibilityLabel).toBe(
      "Savings in April 2026, £103,400",
    );
    expect(screen.getByTestId("h-schedule-difference-working")).toBeOnTheScreen();
  });

  it("lists every month behind the drawer, marking a carried month and the differences", async () => {
    await show(states.repayment);
    await userEvent.setup().press(screen.getByTestId("h-schedule-data-toggle"));
    expect(screen.getByTestId("h-schedule-months-row-2026-02").props.accessibilityLabel).toBe(
      "February 2026, £99,400, Schedule £99,500, Difference: −£100",
    );
    expect(screen.getByTestId("h-schedule-months-row-2026-03").props.accessibilityLabel).toBe(
      "March 2026, £99,400, Schedule £98,998, Carried",
    );
    expect(screen.getByTestId("h-schedule-months-row-2026-04").props.accessibilityLabel).toBe(
      "April 2026, £98,600, Schedule £98,492, Difference: +£108",
    );
  });

  it("names what is missing and offers no schedule figure", async () => {
    await show(states.noRate);
    expect(screen.getByTestId("h-schedule")).toHaveTextContent(
      /There is no schedule to compare with, as your interest rate is not saved\./,
    );
    expect(screen.queryByTestId("h-schedule-difference")).toBeNull();
  });

  it("titles an interest-only schedule so", async () => {
    await show(states.interestOnly);
    expect(screen.getByText("Against the interest-only schedule")).toBeOnTheScreen();
    expect(screen.queryByText("Against the repayment schedule")).toBeNull();
    expect(screen.getByTestId("h-schedule")).toHaveTextContent(
      /Your mortgage is interest-only, so the schedule stays at the balance recorded in January 2026\./,
    );
  });

  it("on a joint mortgage says the whole loan and uses your share for equity and savings", async () => {
    await show(states.joint);
    expect(screen.getByTestId("h-schedule")).toHaveTextContent(
      /These are the whole loan, held jointly\. Equity and savings below use your share of it, as net worth does\./,
    );
    // Equity in April: 312,000 less 98,600 / 2 = 49,300 is 262,700.
    expect(screen.getByTestId("h-equity-latest").props.accessibilityLabel).toBe(
      "Equity in April 2026, £262,700",
    );
    const user = userEvent.setup();
    await user.press(screen.getByTestId("h-schedule-data-toggle"));
    // Web heads this column "Whole loan" on a joint mortgage, so the row says so.
    expect(screen.getByTestId("h-schedule-months-row-2026-04").props.accessibilityLabel).toMatch(
      /^April 2026, £98,600, .*Whole loan\. /,
    );
    await user.press(screen.getByTestId("h-equity-data-toggle"));
    await user.press(screen.getByTestId("h-savings-data-toggle"));
    expect(screen.getByTestId("h-equity-months-row-2026-04").props.accessibilityLabel).toBe(
      "April 2026, £262,700, Property £312,000, Saved, Your share of the mortgage: £49,300",
    );
    expect(screen.getByTestId("h-savings-months-row-2026-04").props.accessibilityLabel).toBe(
      "April 2026, £103,400, Your share of the mortgage £49,300, Not all recorded",
    );
  });

  it("leaves out equity with no linked property and savings with no savings accounts", async () => {
    await show(states.mortgageOnly);
    expect(screen.queryByTestId("h-equity")).toBeNull();
    expect(screen.queryByTestId("h-savings")).toBeNull();
    expect(screen.getByTestId("h-schedule")).toBeOnTheScreen();
  });
});
