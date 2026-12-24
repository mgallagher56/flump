import { render, screen, userEvent } from "@testing-library/react-native";
import { CountryContext } from "../../country/ukRules";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InvoiceStatusSheet } from "./InvoiceStatusSheet";
import type { InvoiceStatusSheetProps } from "./InvoiceStatusSheet";
import { invoiceStatusSheetStates } from "./InvoiceStatusSheet.states";

const draw = (props: InvoiceStatusSheetProps) =>
  render(
    <ThemeProvider scheme="light">
      <InvoiceStatusSheet {...props} />
    </ThemeProvider>,
  );

describe("InvoiceStatusSheet", () => {
  it("names each invoice with its total, dates and tax year", async () => {
    await draw(invoiceStatusSheetStates.issueAndPay);
    expect(
      screen.getByRole("header", { name: "Issue or mark 3 invoices as paid?" }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("invoice-status-sheet-p2")).toHaveTextContent(
      "INV-0005: Quayside LtdThis invoice for £144.00, dated 1 Mar 2026, will be marked as paid on 5 Apr 2026. It will count as paid in the 2025/26 tax year.",
    );
    expect(screen.getByText(/does not add it to Self Assessment/)).toBeOnTheScreen();
  });

  it("confirms from its own button only", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...invoiceStatusSheetStates.issueOne, onConfirm, onCancel });
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Confirm and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows the first eight invoices, and every one on request", async () => {
    const user = userEvent.setup();
    await draw(invoiceStatusSheetStates.many);
    expect(screen.getByText("INV-108: Harbour Ltd")).toBeOnTheScreen();
    expect(screen.queryByText("INV-109: Harbour Ltd")).toBeNull();
    await user.press(screen.getByRole("button", { name: "Show all 12 invoices" }));
    expect(screen.getByText("INV-112: Harbour Ltd")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Show fewer" })).toBeOnTheScreen();
  });

  it("names no tax year and no Self Assessment outside the UK", async () => {
    await render(
      <CountryContext.Provider value="IE">
        <ThemeProvider scheme="light">
          <InvoiceStatusSheet {...invoiceStatusSheetStates.issueAndPay} />
        </ThemeProvider>
      </CountryContext.Provider>,
    );
    expect(screen.getByText(/marked as paid on 5 Apr 2026/)).toBeOnTheScreen();
    expect(screen.queryByText(/tax year/)).toBeNull();
    expect(screen.queryByText(/Self Assessment/)).toBeNull();
  });

  it("does not point to Self Assessment while that area is off", async () => {
    await draw({ ...invoiceStatusSheetStates.issueAndPay, selfAssessmentAreaOn: false });
    expect(screen.getByText(/in the 2025\/26 tax year/)).toBeOnTheScreen();
    expect(screen.queryByText(/Self Assessment/)).toBeNull();
  });

  it("warns when the same save changes Self Assessment records", async () => {
    await draw(invoiceStatusSheetStates.withTaxRecords);
    expect(screen.getByText(/Check that none of them is for these invoices/)).toBeOnTheScreen();
    expect(screen.queryByText(/choose Add to Self Assessment/)).toBeNull();
  });

  it("shows a failed save in the sheet", async () => {
    await draw(invoiceStatusSheetStates.failed);
    expect(screen.getByTestId("invoice-status-sheet-error")).toBeOnTheScreen();
  });

  it.each(Object.entries(invoiceStatusSheetStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<InvoiceStatusSheet {...props} />);
    },
  );
});
