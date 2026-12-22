import { act, render, screen, userEvent } from "@testing-library/react-native";
import { fakeApi, withApi } from "../../data/fakeApi";
import type { ReceiptDevice, ReceiptDownload } from "../../data/receiptFiles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ReceiptViewerSheet } from "./ReceiptViewerSheet";
import { receiptViewerSheetStates } from "./ReceiptViewerSheet.states";

const URI = "file:///cache/receipts/receipt-1.pdf";
const READY: ReceiptDownload = { kind: "ready", uri: URI };

/** A form whose receipt is asked for, with a download the test ends. */
async function show() {
  const waiting: Array<(result: ReceiptDownload) => void> = [];
  const api = fakeApi({});
  const receipts: ReceiptDevice = {
    uploadApi: api.client,
    bytesOf: jest.fn(),
    pick: jest.fn(),
    prepare: jest.fn(),
    download: jest.fn(
      () =>
        new Promise<ReceiptDownload>((resolve) => {
          waiting.push(resolve);
        }),
    ),
    discard: jest.fn(async () => undefined),
    discardChosen: jest.fn(async () => undefined),
    open: jest.fn(),
  };
  const { ui } = withApi(
    <ReceiptViewerSheet {...receiptViewerSheetStates.default} />,
    api.client,
    undefined,
    receipts,
  );
  const tree = await render(ui);
  const user = userEvent.setup();
  await user.press(screen.getByTestId("view"));
  const download = (result: ReceiptDownload) => act(async () => waiting.shift()?.(result));
  return { tree, user, receipts, download };
}

describe("ReceiptViewerSheet", () => {
  it("shows the stored receipt, and deletes its file when the form goes", async () => {
    const { tree, receipts, download } = await show();
    await download(READY);
    expect(screen.getByText("Receipt for Hosting")).toBeOnTheScreen();
    expect(receipts.discard).not.toHaveBeenCalled();
    await tree.unmount();
    expect(receipts.discard).toHaveBeenCalledWith(URI);
  });

  it("deletes a file that arrives after the form has gone", async () => {
    const { tree, receipts, download } = await show();
    await tree.unmount();
    await download(READY);
    expect(receipts.discard).toHaveBeenCalledWith(URI);
  });

  it("does not show a file that arrives after Close, and deletes it", async () => {
    const { user, receipts, download } = await show();
    await user.press(screen.getByTestId("tax-receipt-viewer-close"));
    await download(READY);
    expect(screen.queryByTestId("tax-receipt-sheet")).toBeNull();
    expect(receipts.discard).toHaveBeenCalledWith(URI);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<ReceiptViewerSheet {...receiptViewerSheetStates.default} />);
  });
});
