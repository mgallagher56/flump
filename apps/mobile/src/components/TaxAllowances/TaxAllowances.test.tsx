import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TaxAllowances } from "./TaxAllowances";
import type { TaxAllowancesProps } from "./TaxAllowances";
import { taxAllowancesStates } from "./TaxAllowances.states";

const show = (props: TaxAllowancesProps) =>
  render(
    <ThemeProvider scheme="light">
      <TaxAllowances {...props} />
    </ThemeProvider>,
  );
const row = (id: string) => screen.getByTestId(`tax-allowances-rows-row-${id}`);

describe("TaxAllowances", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("starts open with one row an allowance, each read out with its figure and reason", async () => {
    await show(taxAllowancesStates.used);
    expect(screen.getByRole("button", { name: "Your tax allowances" })).toBeExpanded();
    // 700 x 9 months from April to December.
    expect(row("isa")).toHaveAccessibleName(
      "ISA allowance, £6,300 of £20,000, Paid in since 6 April, from your monthly saving.",
    );
    expect(row("savings-interest")).toHaveAccessibleName(
      /^Personal Savings Allowance, £600 of £1,000, /,
    );
    expect(row("dividends")).toHaveAccessibleName(/^Dividend allowance, £300 of £500, /);
  });

  it("says a figure is not worked out, never £0, when the records were not read", async () => {
    await show(taxAllowancesStates.recordsNotRead);
    expect(row("savings-interest")).toHaveAccessibleName(
      "Personal Savings Allowance, Not worked out, Your Self Assessment records could not be loaded.",
    );
    expect(row("isa")).toHaveAccessibleName(/£6,300 of £20,000/);
  });

  it("keeps what is counted and the unverified notice in view", async () => {
    await show(taxAllowancesStates.nothingRecorded);
    expect(screen.getByTestId("tax-allowances-notes")).toBeOnTheScreen();
    expect(screen.getByText(/have not yet been checked and signed off/)).toBeOnTheScreen();
  });

  it("shows the sums behind the figures on request", async () => {
    await show(taxAllowancesStates.above);
    expect(screen.queryByText(/^Interest recorded/)).toBeNull();
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(screen.getByRole("button", { name: "How this is worked out" }));
    // 1,400 - 1,000 = 400.
    expect(screen.getByText(/^Interest recorded: £1,400\..*Above: £400\.$/)).toBeOnTheScreen();
  });
});
