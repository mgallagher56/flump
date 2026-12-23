import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { OverTimeSection } from "./OverTimeSection";
import type { OverTimeSectionProps } from "./OverTimeSection";
import { overTimeSectionStates } from "./OverTimeSection.states";

async function show(props: OverTimeSectionProps) {
  await render(
    <ThemeProvider scheme="light">
      <OverTimeSection {...props} testID="s" />
    </ThemeProvider>,
  );
}

describe("OverTimeSection", () => {
  it("names the holdings chart with web's title and summary, largest share first", async () => {
    await show(overTimeSectionStates.holdings);
    expect(screen.getByText("Where your money is held over time")).toBeOnTheScreen();
    // November: cash 1,500 and savings 3,500 of 5,000, so savings is the largest share, 70%.
    expect(screen.getByTestId("s-chart").props.accessibilityLabel).toBe(
      "What you own by month. The largest share is in savings (70%). Filled dots mark months with a check-in. Savings, £3,500 from £3,000. Cash, £1,500 from £1,000",
    );
  });

  it("puts the latest total on its own line beside its working", async () => {
    await show(overTimeSectionStates.holdings);
    // 1,500 + 3,500 = 5,000 owned in November.
    expect(screen.getByTestId("s-total").props.accessibilityLabel).toBe(
      "What you own in November 2026: £5,000",
    );
    expect(screen.getByTestId("s-total-working")).toBeOnTheScreen();
  });

  it("lists each month's groups, shares and total behind Show data", async () => {
    await show(overTimeSectionStates.holdings);
    expect(screen.queryByTestId("s-month-2026-11")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("s-data-toggle"));
    const november = screen.getByTestId("s-month-2026-11");
    expect(november).toHaveTextContent(/November 2026, Recorded/);
    // Cash 1,500 of 5,000 is 30%; savings 3,500 is 70%.
    expect(november).toHaveTextContent(/Cash£1,50030%/);
    expect(november).toHaveTextContent(/Savings£3,50070%/);
    expect(november).toHaveTextContent(/What you own£5,000/);
    expect(screen.getByTestId("s-month-2026-10")).toHaveTextContent(
      /October 2026, Carried forward/,
    );
  });

  it("words the debts change unsigned since the first month", async () => {
    await show(overTimeSectionStates.debts);
    // The card went from 900 owed to 600: a change of 300, worded the same either way.
    expect(screen.getByTestId("s-chart").props.accessibilityLabel).toBe(
      "What you owe by month. What you owe changed by £300 since September 2026. Filled dots mark months with a check-in. Debts, £600 from £900",
    );
    expect(screen.getByTestId("s-total").props.accessibilityLabel).toBe(
      "What you owe in November 2026: £600",
    );
  });
});
