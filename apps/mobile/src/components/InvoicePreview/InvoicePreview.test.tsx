import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { rowsThatNeverWrap } from "../../testing/keptShares";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { InvoicePreview } from "./InvoicePreview";
import type { InvoicePreviewProps } from "./InvoicePreview";
import { invoicePreviewStates } from "./InvoicePreview.states";

const show = (props: InvoicePreviewProps, scheme: "light" | "dark" = "light") =>
  render(
    <ThemeProvider scheme={scheme}>
      <InvoicePreview {...props} />
    </ThemeProvider>,
  );

const atWidth = (width: number, fontScale = 1) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 1330, scale: 2, fontScale });

const HEADING = { includeHiddenElements: true };
const LINE = "invoice-preview-paper-line-22222222-2222-4222-8222-222222222201";

describe("InvoicePreview", () => {
  afterEach(() => jest.restoreAllMocks());

  it("stacks the lines when larger text leaves the columns no room for the words", async () => {
    atWidth(597, 1.3);
    await show(invoicePreviewStates.draftWithTwoRates);
    expect(screen.queryByText("Hours", HEADING)).toBeNull();
  });

  it("puts the lines in the printed columns where there is room, and stacks them on a narrow phone", async () => {
    atWidth(597);
    await show(invoicePreviewStates.draftWithTwoRates);
    const row = within(screen.getByTestId(LINE));
    for (const cell of ["5 Nov 2026", "Design review", "5.00", "£80.00", "£400.00"]) {
      expect(row.getByText(cell)).toBeOnTheScreen();
    }
    expect(screen.getByText("Hours", HEADING)).toBeOnTheScreen();
    await screen.unmount();

    atWidth(390);
    await show(invoicePreviewStates.draftWithTwoRates);
    expect(
      within(screen.getByTestId(LINE)).getByText("5 Nov 2026 · 5.00 hours · £80.00 per hour"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Hours", HEADING)).toBeNull();
  });

  it("lets an amount go under its words where a narrow phone has no room for both", async () => {
    atWidth(390, 1.2);
    await show(invoicePreviewStates.draftWithTwoRates);
    expect(viewStyle(screen.getByTestId(LINE).props.style).flexWrap).toBe("wrap");
    expect(rowsThatNeverWrap(screen.container)).toEqual([]);
  });

  it("draws the invoice as it will be sent, with pence on every figure", async () => {
    await show(invoicePreviewStates.issued);
    for (const words of [
      "Preview invoice INV-0002",
      "Studio North Ltd",
      "VAT number GB123456789",
      "Albion Retail",
      "BACS within 30 days",
    ]) {
      expect(screen.getByText(words)).toBeOnTheScreen();
    }
    // By hand: 5 hours x £80 = £400; 20% VAT = £80; £480 in all.
    for (const label of [
      "Issue date, 6 Nov 2026",
      "Due date, 6 Dec 2026",
      "Rate, £80.00 per hour",
      "Amount due, £480.00",
      "Subtotal (5.00 hours), £400.00",
      "VAT (20%), £80.00",
      "Total due, £480.00",
    ]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    expect(screen.queryByText("Status")).toBeNull();
    expect(screen.getByTestId(LINE)).toHaveProp(
      "accessibilityLabel",
      "Design review, 5 Nov 2026, 5.00 hours, £400.00",
    );
  });

  it("says Draft, gives each line its rate when they differ, and leaves VAT out when none is charged", async () => {
    await show(invoicePreviewStates.draftWithTwoRates);
    expect(screen.getByLabelText("Status, Draft")).toBeOnTheScreen();
    expect(screen.getByTestId(LINE)).toHaveProp(
      "accessibilityLabel",
      "Design review, 5 Nov 2026, 5.00 hours, £80.00 per hour, £400.00",
    );
    expect(screen.queryByLabelText(/per hour$/)).toBeNull();
    expect(screen.queryByText(/^VAT \(/)).toBeNull();
    // By hand: £400 + 2.5 x £62.50 (£156.25) = £556.25.
    expect(screen.getByLabelText("Total due, £556.25")).toBeOnTheScreen();
  });

  it("a paid invoice says what was paid and when", async () => {
    await show(invoicePreviewStates.paid);
    expect(screen.getByLabelText("Paid date, 20 Nov 2026")).toBeOnTheScreen();
    expect(screen.getByLabelText("Amount paid, £480.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total paid, £480.00")).toBeOnTheScreen();
  });

  it("a void invoice asks for no payment: neither due nor paid, and no payment details", async () => {
    await show(invoicePreviewStates.void);
    expect(screen.getByLabelText("Status, Void")).toBeOnTheScreen();
    expect(screen.getByLabelText("Amount, £480.00")).toBeOnTheScreen();
    expect(screen.getByLabelText("Total, £480.00")).toBeOnTheScreen();
    expect(screen.queryByText(/ due$/)).toBeNull();
    expect(screen.queryByText("Payment details")).toBeNull();
    expect(screen.queryByText("BACS within 30 days")).toBeNull();
  });

  it("shows and shares the extra detail only once it is ticked", async () => {
    const onShare = jest.fn();
    await show({ ...invoicePreviewStates.issued, onShare });
    expect(screen.queryByText("Reviewed the checkout flow.")).toBeNull();
    await userEvent.press(screen.getByRole("button", { name: "Share as PDF" }));
    expect(onShare).toHaveBeenLastCalledWith({ showExtraDetail: false });
    await userEvent.press(screen.getByRole("checkbox", { name: "Show extra detail" }));
    expect(screen.getByText("Reviewed the checkout flow.")).toBeOnTheScreen();
    await userEvent.press(screen.getByRole("button", { name: "Share as PDF" }));
    expect(onShare).toHaveBeenLastCalledWith({ showExtraDetail: true });
  });

  it("greys the extra detail tick, and says why, when no entry has any", async () => {
    await show(invoicePreviewStates.draftWithTwoRates);
    expect(screen.getByRole("checkbox", { name: "Show extra detail" })).toBeDisabled();
    expect(
      screen.getByText("None of the entries on this invoice has extra detail."),
    ).toBeOnTheScreen();
  });

  it("is busy while the PDF is made, says when it could not be, and closes", async () => {
    const onShare = jest.fn();
    await show({ ...invoicePreviewStates.pdfBusy, onShare });
    const share = screen.getByRole("button", { name: "Share as PDF" });
    expect(share).toBeBusy();
    await userEvent.press(share);
    expect(onShare).not.toHaveBeenCalled();
    await screen.unmount();

    const onClose = jest.fn();
    await show({ ...invoicePreviewStates.pdfFailed, onClose });
    expect(screen.getByText("We could not prepare that PDF. Try again.")).toBeOnTheScreen();
    await userEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("is black on white paper in the dark theme too", async () => {
    await show(invoicePreviewStates.issued, "dark");
    expect(light.colors["material.document.paper"]).toBe(dark.colors["material.document.paper"]);
    expect(viewStyle(screen.getByTestId("invoice-preview-paper").props.style).backgroundColor).toBe(
      light.colors["material.document.paper"],
    );
  });

  it.each(Object.entries(invoicePreviewStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<InvoicePreview {...props} />);
  });
});
