import { RECEIPT } from "@flump/copy/selfAssessment";
import { useEffect, useRef, useState } from "react";
import type { ReadyReceipt, ReceiptChange, ReceiptSource } from "../../data/receiptFiles";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";

/** A stored receipt, as the list read gives it. */
interface SavedReceipt {
  name: string;
  mimeType: string | null;
}

/** What a receipt pick gave the form: a file ready to send, a refusal in web's words, or nothing. */
export type ReceiptPick =
  | { kind: "ready"; file: ReadyReceipt }
  | { kind: "refused"; error: string }
  | { kind: "cancelled" };

/** What a form with a receipt takes from its screen. */
export interface ReceiptDraftOptions {
  /** The stored receipt, or null. */
  savedReceipt?: SavedReceipt | null;
  /**
   * Opens the camera, the photo library or the file picker and gets the file ready (an image made
   * smaller). Without it the form has no receipt part (a build without the pickers).
   */
  pickReceipt?: (source: ReceiptSource) => Promise<ReceiptPick>;
  /**
   * Removes a chosen file and the picker's copy it was made from. The form calls it when a chosen
   * file is replaced or removed, a pick ends after the form is gone or a newer pick won, and when
   * the form closes (a file already sent is removed by the upload too; removing twice is fine).
   */
  discardReceipt?: (file: ReadyReceipt) => void;
}

/** The receipt of a form that is being filled in. `ReceiptField` draws it. */
export function useReceiptDraft({
  savedReceipt = null,
  pickReceipt,
  discardReceipt,
}: ReceiptDraftOptions) {
  const markEdited = useMarkSheetEdited();
  const [change, setChange] = useState<ReceiptChange>({ kind: "keep" });
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A newer pick wins: an older one still shrinking is dropped when it ends (web's `receiptPick`).
  const lastPick = useRef(0);
  // The file the person chose, whatever the state shows: what is let go when it goes or the form does.
  const chosen = useRef<ReadyReceipt | null>(null);
  const discardRef = useRef(discardReceipt);
  useEffect(() => {
    discardRef.current = discardReceipt;
  }, [discardReceipt]);
  useEffect(
    () => () => {
      // Closed without a result to use: a pick still shrinking is dropped, the chosen file goes.
      lastPick.current += 1;
      if (chosen.current) {
        discardRef.current?.(chosen.current);
        chosen.current = null;
      }
    },
    [],
  );
  const holdChosen = (file: ReadyReceipt | null) => {
    const previous = chosen.current;
    chosen.current = file;
    if (previous) {
      discardReceipt?.(previous);
    }
  };

  const pick = async (source: ReceiptSource) => {
    if (!pickReceipt) {
      return;
    }
    lastPick.current += 1;
    const current = lastPick.current;
    setError(null);
    setPreparing(true);
    // From here, not once it is ready: a sheet closed meanwhile would lose the photo.
    markEdited();
    let result: ReceiptPick;
    try {
      result = await pickReceipt(source);
    } catch {
      result = { kind: "refused", error: RECEIPT.imageReadError };
    }
    if (current !== lastPick.current) {
      // A newer pick won, the file was removed or the form closed: nothing uses this file.
      if (result.kind === "ready") {
        discardReceipt?.(result.file);
      }
      return;
    }
    setPreparing(false);
    if (result.kind === "refused") {
      setError(result.error);
    } else if (result.kind === "ready") {
      holdChosen(result.file);
      setChange({ kind: "upload", file: result.file });
    }
  };

  const remove = () => {
    markEdited();
    lastPick.current += 1;
    setPreparing(false);
    setError(null);
    holdChosen(null);
    setChange({ kind: savedReceipt ? "clear" : "keep" });
  };

  return {
    /** False in a build without the pickers. */
    offered: pickReceipt !== undefined,
    /** What the save is to do. */
    change,
    /** The stored receipt, while it is still the one the form would keep. */
    saved: change.kind === "keep" ? savedReceipt : null,
    /** The newly chosen file. */
    file: change.kind === "upload" ? change.file : null,
    /** An image is being made smaller: a save waits for it. */
    preparing,
    error,
    pick,
    remove,
  };
}

export type ReceiptDraft = ReturnType<typeof useReceiptDraft>;
