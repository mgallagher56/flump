import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TaxRecordForm } from "./TaxRecordForm";
import type { TaxRecordFormProps } from "./TaxRecordForm";
import { taxRecordFormStates } from "./TaxRecordForm.states";

const draw = (props: TaxRecordFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <TaxRecordForm {...props} />
    </ThemeProvider>,
  );

const typeDate = async (
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  [d, m, y]: [string, string, string],
) => {
  for (const [part, value] of [
    ["day", d],
    ["month", m],
    ["year", y],
  ] as const) {
    await user.clear(screen.getByTestId(`${id}-${part}`));
    await user.type(screen.getByTestId(`${id}-${part}`), value);
  }
};

describe("TaxRecordForm", () => {
  it("adds a record with web's fields: the values it gives, and nothing about links or receipts", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    expect(screen.getByRole("header", { name: "Add a record" })).toBeOnTheScreen();
    await user.type(screen.getByTestId("tax-record-form-name"), "Design work");
    await user.type(screen.getByTestId("tax-record-form-amount"), "2000");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith({
      name: "Design work",
      source: "self-employed",
      type: "income",
      category: "self_employed_income",
      amount: 2000,
      date: "2026-04-06",
      frequency: "monthly",
      endDate: "",
      notes: "",
    });
  });

  it("refuses a blank name and a £0 amount in web's words, and sends nothing", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave, onInvalid });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-amount"), "0");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(screen.getByText("Enter a name for this record.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount above £0.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledTimes(1);
  });

  it("refuses a date outside the supported tax years in web's words", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-name"), "Old job");
    await user.type(screen.getByTestId("tax-record-form-amount"), "100");
    // 5 April 2020 is the day before the first supported year (2020/21) starts.
    await typeDate(user, "tax-record-form-date", ["5", "4", "2020"]);
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(
      screen.getByText("Enter a date between 6 April 2020 and 5 April 2028."),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    // 6 April 2020, its first day, is taken.
    await typeDate(user, "tax-record-form-date", ["6", "4", "2020"]);
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ date: "2020-04-06" }));
  });

  it("an amount is sent to the penny: a third decimal is refused, as web rounds to 2 places", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-name"), "Boiler repair");
    await user.type(screen.getByTestId("tax-record-form-amount"), "245.505");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.clear(screen.getByTestId("tax-record-form-amount"));
    await user.type(screen.getByTestId("tax-record-form-amount"), "245.50");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ amount: 245.5 }));
  });

  it("a half-typed end date says so under the field and blocks Save; a whole one or none is sent", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("tax-record-form-name"), "Design work");
    await user.type(screen.getByTestId("tax-record-form-amount"), "2000");
    // Day and month only: not a date, and never sent as "carries on".
    await user.type(screen.getByTestId("tax-record-form-end-date-day"), "5");
    await user.type(screen.getByTestId("tax-record-form-end-date-month"), "4");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(
      screen.getByText("Enter a date between 6 April 2020 and 5 April 2028."),
    ).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await user.type(screen.getByTestId("tax-record-form-end-date-year"), "2027");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ endDate: "2027-04-05" }));
    expect(screen.queryByText("Enter a date between 6 April 2020 and 5 April 2028.")).toBeNull();
    // A one-off has no end date, so what was typed there no longer counts.
    await user.clear(screen.getByTestId("tax-record-form-end-date-year"));
    await user.press(screen.getByTestId("tax-record-form-frequency-one-off"));
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ frequency: "one-off", endDate: "" }),
    );
  });

  it("a one-off has a Date and no end date; a regular record says Per payment and has one", async () => {
    await draw(taxRecordFormStates.add);
    expect(screen.getByText("Per payment")).toBeOnTheScreen();
    expect(screen.getByText("First payment")).toBeOnTheScreen();
    expect(screen.getByText("End date (optional)")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("tax-record-form-frequency-one-off"));
    expect(screen.queryByText("Per payment")).toBeNull();
    expect(screen.queryByText("End date (optional)")).toBeNull();
    expect(screen.getAllByText("Date").length).toBeGreaterThanOrEqual(1);
  });

  it("changing the source starts its first category; a new PAYE record cannot be salary", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.add, onSave });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("tax-record-form-source-paye"));
    await user.press(screen.getByRole("button", { name: "Category and notes" }));
    expect(screen.queryByTestId("tax-record-form-category-paye_salary")).toBeNull();
    expect(screen.getByText("Bonus and overtime")).toBeOnTheScreen();
    await user.type(screen.getByTestId("tax-record-form-name"), "Bonus");
    await user.type(screen.getByTestId("tax-record-form-amount"), "500");
    await user.press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ source: "paye", category: "paye_bonus" }),
    );
  });

  it("web's hint under a category that needs one", async () => {
    await draw(taxRecordFormStates.add);
    const user = userEvent.setup();
    await user.press(screen.getByTestId("tax-record-form-source-savings"));
    await user.press(screen.getByTestId("tax-record-form-type-expense"));
    await user.press(screen.getByRole("button", { name: "Category and notes" }));
    expect(
      screen.getByText(
        "Kept for your records. Fees are not taken off savings interest or dividends for Income Tax.",
      ),
    ).toBeOnTheScreen();
  });

  it("a linked record shows its account read-only, with notes open, and keeps no link control", async () => {
    await draw(taxRecordFormStates.editLinked);
    expect(screen.getByLabelText("Linked account, Flat A")).toBeOnTheScreen();
    expect(
      screen.getByRole("link", { name: "Link this record to an account on the website" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Not linked")).toBeNull();
    // The saved record has notes, so "Category and notes" starts open.
    expect(screen.getByTestId("tax-record-form-notes")).toHaveDisplayValue("Agent pays on the 6th");
  });

  it("edit offers Delete, which asks the screen", async () => {
    const onDelete = jest.fn();
    await draw({ ...taxRecordFormStates.editLinked, onDelete });
    await userEvent.setup().press(screen.getByTestId("tax-record-form-delete"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("offline: says so, and Save sends nothing", async () => {
    const onSave = jest.fn();
    await draw({ ...taxRecordFormStates.offline, onSave });
    expect(screen.getByTestId("tax-record-form-offline")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByTestId("tax-record-form-save"));
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each(Object.entries(taxRecordFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<TaxRecordForm {...props} />);
  });
});
