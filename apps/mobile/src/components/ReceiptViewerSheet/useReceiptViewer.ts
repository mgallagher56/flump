import { RECEIPT } from "@flump/copy/selfAssessment";
import { useEffect, useRef, useState } from "react";
import { useReceiptDevice } from "../../data/ApiProvider";
import type { TaxReceiptViewerState } from "../TaxReceiptViewer/TaxReceiptViewer";

/** A stored receipt's name to show. One kept before names were has none. */
export const receiptName = (filename: string | null | undefined, mimeType?: string | null) =>
  filename || (mimeType?.includes("pdf") ? "receipt.pdf" : "receipt");

/** A stored receipt: the path of its file, and what it is a receipt for. */
export interface ReceiptToView {
  path: string;
  recordName: string;
  filename: string;
  mimeType: string | null;
}

/**
 * Opens one stored receipt at a time: downloads its file, hands it to the share sheet, and deletes
 * it once the viewer closes or goes.
 */
export function useReceiptViewer() {
  const receipts = useReceiptDevice();
  const [shown, setShown] = useState<{
    receipt: ReceiptToView;
    state: TaxReceiptViewerState;
  } | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  // Counts the receipts asked for and closed, so a download that ends late is never shown.
  const asked = useRef(0);

  useEffect(
    () => () => {
      asked.current += 1;
    },
    [],
  );

  const uri = shown?.state.status === "ready" ? shown.state.uri : null;
  useEffect(() => {
    if (!uri) {
      return;
    }
    return () => {
      void receipts?.discard(uri);
    };
  }, [uri, receipts]);

  const view = async (receipt: ReceiptToView) => {
    if (!receipts) {
      return;
    }
    asked.current += 1;
    const ask = asked.current;
    setOpenError(null);
    setShown({ receipt, state: { status: "loading" } });
    const fetched = await receipts.download(receipt.path, receipt.mimeType);
    if (ask !== asked.current) {
      // Closed while it downloaded: nothing shows it, so it goes now.
      if (fetched.kind === "ready") {
        void receipts.discard(fetched.uri);
      }
      return;
    }
    setShown({
      receipt,
      state:
        fetched.kind === "ready" ? { status: "ready", uri: fetched.uri } : { status: "failed" },
    });
  };
  const close = () => {
    asked.current += 1;
    setShown(null);
  };
  const open = async () => {
    if (!receipts || shown?.state.status !== "ready" || opening) {
      return;
    }
    setOpening(true);
    setOpenError(null);
    const outcome = await receipts.open(shown.state.uri, shown.receipt.mimeType);
    setOpening(false);
    if (outcome === "failed") {
      setOpenError(RECEIPT.openFailed);
    }
  };

  return {
    /** Undefined in a build without the pickers, which has no receipts. */
    view: receipts ? (receipt: ReceiptToView) => void view(receipt) : undefined,
    shown,
    opening,
    openError,
    open: () => void open(),
    close,
  };
}
