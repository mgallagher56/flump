import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TaxReceiptViewer } from "./TaxReceiptViewer";
import type { TaxReceiptViewerProps } from "./TaxReceiptViewer";
import { taxReceiptViewerStates } from "./TaxReceiptViewer.states";

const show = (props: TaxReceiptViewerProps) =>
  render(
    <ThemeProvider scheme="light">
      <TaxReceiptViewer {...props} />
    </ThemeProvider>,
  );

describe("TaxReceiptViewer", () => {
  it("titles it as web does and shows an image as a preview named for screen readers", async () => {
    await show(taxReceiptViewerStates.image);
    expect(screen.getByRole("header")).toHaveTextContent("Receipt for Printer ink");
    const image = screen.getByTestId("tax-receipt-viewer-image");
    expect(image.props.source).toEqual({ uri: "file:///cache/receipts/receipt-1.jpeg" });
    expect(image.props.accessibilityLabel).toBe("Receipt for Printer ink");
    expect(screen.getByText("ink-receipt.jpg")).toBeOnTheScreen();
  });

  it("shows a PDF as web's file tile, never an image", async () => {
    await show(taxReceiptViewerStates.pdf);
    expect(screen.getByText("PDF document")).toBeOnTheScreen();
    expect(screen.queryByTestId("tax-receipt-viewer-image")).toBeNull();
  });

  it("shows web's no-preview tile when an image will not load", async () => {
    await show(taxReceiptViewerStates.image);
    await fireEvent(screen.getByTestId("tax-receipt-viewer-image"), "error");
    expect(await screen.findByText("No preview for this file")).toBeOnTheScreen();
  });

  it("labels its spinner with the receipt being fetched, not the words for making a file smaller", async () => {
    await show(taxReceiptViewerStates.loading);
    const spinner = screen.getByTestId("tax-receipt-viewer-loading");
    expect(spinner.props.accessibilityLabel).toBe("Getting the receipt.");
  });

  it("keeps Open off until the file is here, and says when it could not be fetched", async () => {
    const onOpen = jest.fn();
    const view = await show({ ...taxReceiptViewerStates.loading, onOpen });
    await fireEvent.press(screen.getByTestId("tax-receipt-viewer-open"));
    expect(onOpen).not.toHaveBeenCalled();
    await view.rerender(
      <ThemeProvider scheme="light">
        <TaxReceiptViewer {...taxReceiptViewerStates.failed} />
      </ThemeProvider>,
    );
    expect(
      screen.getByText("We could not open this receipt. Check your connection and try again."),
    ).toBeOnTheScreen();
  });

  it("opens and closes on its two buttons", async () => {
    const onOpen = jest.fn();
    const onClose = jest.fn();
    await show({ ...taxReceiptViewerStates.pdf, onOpen, onClose });
    await fireEvent.press(screen.getByTestId("tax-receipt-viewer-open"));
    await fireEvent.press(screen.getByTestId("tax-receipt-viewer-close"));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(taxReceiptViewerStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<TaxReceiptViewer {...props} />);
    },
  );
});
