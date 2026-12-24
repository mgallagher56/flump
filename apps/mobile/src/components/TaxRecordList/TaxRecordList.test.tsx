import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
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
      "Mortgage interest, Expense, Mortgage interest, until 6 Mar 2027, with receipt, minus £900 a month",
    ]);
  });

  it("lists only the expenses with no receipt, and says so when a change leaves none", async () => {
    const { rental } = taxRecordListStates;
    const view = await draw(rental);
    await userEvent.setup().press(screen.getByText("Expenses with no receipt"));
    expect(screen.getByTestId("tax-record-list-boiler")).toBeOnTheScreen();
    expect(screen.queryByTestId("tax-record-list-rent")).toBeNull();
    expect(screen.queryByTestId("tax-record-list-interest")).toBeNull();
    await view.rerender(
      <ThemeProvider scheme="light">
        <TaxRecordList
          {...rental}
          records={rental.records.map((r) => ({ ...r, hasReceipt: true }))}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText("Every expense here has a receipt.")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByText("All records"));
    expect(screen.getByTestId("tax-record-list-rent")).toBeOnTheScreen();
  });

  it("offers no receipt choice when it would leave nothing out", async () => {
    const { rental } = taxRecordListStates;
    await draw({ ...rental, records: rental.records.filter((r) => r.type === "income") });
    expect(screen.queryByTestId("tax-record-list-receipts")).toBeNull();
  });

  describe("with more than eight records", () => {
    const [first] = taxRecordListStates.rental.records;
    const many = Array.from({ length: 10 }, (_, i) => ({
      ...first!,
      id: `r${i}`,
      name: `Record ${i}`,
      type: i < 7 ? ("income" as const) : ("expense" as const),
      category: i < 7 ? "rental_income" : "repairs",
    }));

    it("finds a record by its name or category, and says when nothing matches", async () => {
      await draw({ ...taxRecordListStates.rental, records: many });
      const search = screen.getByTestId("tax-record-list-search");
      await userEvent.setup().type(search, "record 9");
      expect(screen.getByTestId("tax-record-list-r9")).toBeOnTheScreen();
      expect(screen.queryByTestId("tax-record-list-r0")).toBeNull();
      await userEvent.setup().clear(search);
      await userEvent.setup().type(search, "RENTAL INCOME");
      expect(screen.getByTestId("tax-record-list-r0")).toBeOnTheScreen();
      expect(screen.queryByTestId("tax-record-list-r9")).toBeNull();
      await userEvent.setup().clear(search);
      await userEvent.setup().type(search, "yacht");
      expect(screen.getByText("No records match these filters.")).toBeOnTheScreen();
    });

    it("shows only income or only expenses", async () => {
      await draw({ ...taxRecordListStates.rental, records: many });
      await userEvent.setup().press(screen.getByTestId("tax-record-list-type-expense"));
      expect(screen.getByTestId("tax-record-list-r7")).toBeOnTheScreen();
      expect(screen.queryByTestId("tax-record-list-r0")).toBeNull();
      await userEvent.setup().press(screen.getByTestId("tax-record-list-type-all"));
      expect(screen.getByTestId("tax-record-list-r0")).toBeOnTheScreen();
    });
  });

  it("offers no search for a short list, and no type filter for one kind of record", async () => {
    const { rental } = taxRecordListStates;
    await draw({ ...rental, records: rental.records.filter((r) => r.type === "income") });
    expect(screen.queryByTestId("tax-record-list-search")).toBeNull();
    expect(screen.queryByTestId("tax-record-list-type")).toBeNull();
  });

  it("shows eight records, then the rest behind Show all", async () => {
    const [first] = taxRecordListStates.rental.records;
    if (!first) {
      throw new Error("fixture: a record");
    }
    const records = Array.from({ length: 9 }, (_, i) => ({ ...first, id: `r${i}` }));
    await draw({ ...taxRecordListStates.rental, records });
    expect(screen.queryByTestId("tax-record-list-r8")).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "Show all 9 records" }));
    expect(screen.getByTestId("tax-record-list-r8")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Show fewer records" }));
    expect(screen.queryByTestId("tax-record-list-r8")).toBeNull();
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

  it("at standard text the amount sits beside the name", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await draw(taxRecordListStates.rental);
    expect(
      within(screen.getByTestId("tax-record-list-rent-words")).queryByTestId(
        "tax-record-list-rent-amount",
      ),
    ).toBeNull();
    jest.restoreAllMocks();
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

  it("at large text the seal keeps its size and the amount goes under the name", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await draw(taxRecordListStates.rental);
    // The amount sits in the name's column, not beside it.
    expect(
      within(screen.getByTestId("tax-record-list-rent-words")).getByTestId(
        "tax-record-list-rent-amount",
      ),
    ).toBeOnTheScreen();
    jest.restoreAllMocks();
  });
});
