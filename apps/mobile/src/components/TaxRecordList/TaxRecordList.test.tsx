import { render, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TaxRecordList } from "./TaxRecordList";
import type { TaxRecordListProps } from "./TaxRecordList";
import { taxRecordListStates } from "./TaxRecordList.states";

const draw = (props: TaxRecordListProps) =>
  render(
    <ThemeProvider scheme="light">
      <TaxRecordList {...props} />
    </ThemeProvider>,
  );

describe("TaxRecordList", () => {
  it("the newest first, each row read as one control: name, category, amount and how often", async () => {
    await draw(taxRecordListStates.rental);
    const rows = screen.getAllByRole("button").map((row) => String(row.props.accessibilityLabel));
    expect(rows).toEqual([
      "Boiler repair, Expense, Repairs and maintenance, minus £245.50",
      "Flat rent, Income, Rental income, £1,500 a month",
      "Mortgage interest, Expense, Mortgage interest, until 6 Mar 2027, minus £900 a month",
    ]);
    expect(screen.getByText("Rental property records for 2026/27")).toBeOnTheScreen();
  });

  it("an expense shows with a minus, an amount with pence keeps them, in tabular numerals", async () => {
    await draw(taxRecordListStates.rental);
    const amount = screen.getByTestId("tax-record-list-boiler-amount");
    expect(amount).toHaveTextContent("-£245.50");
    expect(StyleSheet.flatten(amount.props.style).fontVariant).toEqual(["tabular-nums"]);
    expect(screen.getByTestId("tax-record-list-rent-amount")).toHaveTextContent("£1,500");
  });

  it("an expense uses the shared money sign, as web's Money: an expense of nothing is £0, never -£0", async () => {
    const boiler = taxRecordListStates.rental.records.find((r) => r.id === "boiler");
    if (!boiler) {
      throw new Error("fixture: a record");
    }
    await draw({ ...taxRecordListStates.rental, records: [{ ...boiler, amount: 0 }] });
    expect(screen.getByTestId(`tax-record-list-${boiler.id}-amount`)).toHaveTextContent("£0", {
      exact: true,
    });
    expect(screen.getByRole("button").props.accessibilityLabel).toBe(
      "Boiler repair, Expense, Repairs and maintenance, £0",
    );
  });

  it("a category no list holds shows its id, as web's table", async () => {
    await draw(taxRecordListStates.unlisted);
    expect(screen.getByText("consulting")).toBeOnTheScreen();
    expect(screen.getByText("a year")).toBeOnTheScreen();
  });

  it("a row opens its record", async () => {
    const onOpen = jest.fn();
    await draw({ ...taxRecordListStates.rental, onOpen });
    await userEvent.setup().press(screen.getByTestId("tax-record-list-rent"));
    expect(onOpen).toHaveBeenCalledWith("rent");
  });

  it("each row is at least 48 points high", async () => {
    await draw(taxRecordListStates.rental);
    const row = screen.getByTestId("tax-record-list-rent");
    expect(StyleSheet.flatten(row.props.style).minHeight).toBe(48);
  });

  it.each(Object.entries(taxRecordListStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<TaxRecordList {...props} />);
  });
});
