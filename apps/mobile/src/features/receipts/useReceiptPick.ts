import type { ReceiptPick } from "../../components/ReceiptField/useReceiptDraft";
import { useReceiptDevice } from "../../data/ApiProvider";
import type { ReadyReceipt, ReceiptSource } from "../../data/receiptFiles";

/**
 * The phone's side of a form's receipt: the camera, the photos or the files, then the file made
 * ready (web's `prepareReceiptFile`). Empty in a build without the pickers.
 */
export function useReceiptPick() {
  const receipts = useReceiptDevice();
  if (!receipts) {
    return {};
  }
  return {
    pickReceipt: async (source: ReceiptSource): Promise<ReceiptPick> => {
      const picked = await receipts.pick(source);
      return picked.kind === "picked" ? receipts.prepare(picked.file) : picked;
    },
    discardReceipt: (file: ReadyReceipt) => void receipts.discardChosen(file),
  };
}
