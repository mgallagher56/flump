import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CopyTaxYearForm } from "./CopyTaxYearForm";
import type { CopyTaxYearFormProps } from "./CopyTaxYearForm";
import { copyTaxYearFormStates } from "./CopyTaxYearForm.states";

const draw = (props: CopyTaxYearFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <CopyTaxYearForm {...props} />
    </ThemeProvider>,
  );
const press = (id: string) => userEvent.setup().press(screen.getByTestId(`copy-tax-year-${id}`));

describe("CopyTaxYearForm", () => {
  it("copies last year's regular records into the year shown, ending the earlier ones", async () => {
    const onCopy = jest.fn();
    await draw({ ...copyTaxYearFormStates.twoRecords, onCopy });
    expect(screen.getByTestId("copy-tax-year-count")).toHaveTextContent(
      "2 of 2 records selected to copy into 2026/27.",
    );
    await press("copy");
    const [request, year] = onCopy.mock.calls[0];
    expect(year).toBe("2026/27");
    expect(request.records).toEqual([
      expect.objectContaining({ name: "Flat rent 2026/27", amount: 1000, date: "2026-04-06" }),
      expect.objectContaining({ name: "Landlord insurance", amount: 240.5, date: "2026-04-06" }),
    ]);
    expect(request.capPreviousRecordIds).toEqual([
      { id: "rent", endDate: "2026-03-31" },
      { id: "insurance", endDate: "2026-03-31" },
    ]);
  });

  it("offers to end the earlier records only when copying to a later year", async () => {
    await draw(copyTaxYearFormStates.twoRecords);
    expect(
      screen.getByText("End the earlier records on 31 March 2026, so nothing counts twice"),
    ).toBeOnTheScreen();
    await press("to");
    await press("to-option-2025/26");
    expect(screen.queryByTestId("copy-tax-year-end-earlier")).toBeNull();
  });

  it("shows the saved amount with its pence", async () => {
    await draw(copyTaxYearFormStates.twoRecords);
    expect(screen.getByText("Amount in 2025/26: £240.50")).toBeOnTheScreen();
  });

  it("changes every selected amount from the saved one, and leaves the rest", async () => {
    const onCopy = jest.fn();
    await draw({ ...copyTaxYearFormStates.twoRecords, onCopy });
    await press("tick-insurance");
    await press("change-5");
    await press("change-2");
    await press("copy");
    // By hand: 1,000 x 1.02 = 1,020, from the saved amount, not from the 1,050 before it.
    expect(onCopy.mock.calls[0][0].records).toEqual([expect.objectContaining({ amount: 1020 })]);
  });

  it("names the record with a cleared amount, and never copies it as £0", async () => {
    const onCopy = jest.fn();
    await draw({ ...copyTaxYearFormStates.twoRecords, onCopy });
    await userEvent.setup().clear(screen.getByLabelText("New amount for Landlord insurance"));
    await press("copy");
    expect(screen.getByTestId("copy-tax-year-error")).toHaveTextContent(
      "Landlord insurance: Enter an amount above £0.",
    );
    expect(onCopy).not.toHaveBeenCalled();
    await press("tick-insurance");
    await press("copy");
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("says to select something when nothing is", async () => {
    const onCopy = jest.fn();
    await draw({ ...copyTaxYearFormStates.twoRecords, onCopy });
    await press("all");
    await press("copy");
    expect(screen.getByTestId("copy-tax-year-error")).toHaveTextContent(
      "Select at least one record to copy.",
    );
    expect(onCopy).not.toHaveBeenCalled();
  });

  it("says salary is left out, and what to do with no records", async () => {
    await draw(copyTaxYearFormStates.salaryLeftOut);
    expect(screen.getByTestId("copy-tax-year-salary-skipped")).toBeOnTheScreen();
    expect(screen.queryByTestId("copy-tax-year-tick-salary")).toBeNull();
    await screen.unmount();
    await draw(copyTaxYearFormStates.nothingToCopy);
    expect(screen.getByText("No records in 2025/26 match these choices.")).toBeOnTheScreen();
  });

  it("starts again from the records of the year picked, dropping what was typed", async () => {
    await draw(copyTaxYearFormStates.twoRecords);
    await press("to");
    await press("to-option-2027/28");
    await press("tick-rent");
    await press("from");
    await press("from-option-2026/27");
    // A yearly record counts once, in the year it is dated, so only the rent carries into 2026/27.
    expect(screen.getByTestId("copy-tax-year-count")).toHaveTextContent(/^1 of 1 /);
    expect(screen.getByText("Amount in 2026/27: £1,000.00")).toBeOnTheScreen();
    await press("to");
    await press("to-option-2026/27");
    expect(screen.getByText("No records in 2026/27 match these choices.")).toBeOnTheScreen();
  });

  it("sends nothing while saving or offline", async () => {
    const onCopy = jest.fn();
    await draw({ ...copyTaxYearFormStates.saving, onCopy });
    await press("copy");
    await screen.unmount();
    await draw({ ...copyTaxYearFormStates.offline, onCopy });
    await press("copy");
    expect(screen.getByTestId("copy-tax-year-offline")).toBeOnTheScreen();
    expect(onCopy).not.toHaveBeenCalled();
  });

  it("holds at double text", async () => {
    await expectHoldsAtDoubleText(<CopyTaxYearForm {...copyTaxYearFormStates.twoRecords} />);
  });
});
