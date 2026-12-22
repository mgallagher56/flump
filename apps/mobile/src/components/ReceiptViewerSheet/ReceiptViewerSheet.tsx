import type { ReactNode } from "react";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { Screen } from "../Screen/Screen";
import { SheetModal } from "../SheetModal/SheetModal";
import { TaxReceiptViewer } from "../TaxReceiptViewer/TaxReceiptViewer";
import { useReceiptViewer } from "./useReceiptViewer";
import type { ReceiptToView } from "./useReceiptViewer";

export interface ReceiptViewerSheetProps {
  /**
   * The form the receipt is on. `view` opens a stored receipt; undefined in a build without the
   * pickers, which has no receipts.
   */
  children: (view: ((receipt: ReceiptToView) => void) | undefined) => ReactNode;
}

/**
 * A form, with the sheet that shows its stored receipt over it. The two live and go together, so a
 * receipt never stays over what is opened next, and its file never outlives them.
 */
export function ReceiptViewerSheet({ children }: ReceiptViewerSheetProps) {
  const { system, chosen } = useMotionPreference();
  const { view, shown, opening, openError, open, close } = useReceiptViewer();
  return (
    <>
      {children(view)}
      <SheetModal
        visible={shown !== null}
        animationType={system || chosen ? "none" : "slide"}
        presentationStyle="pageSheet"
        // The phone's own share sheet stands on this one while a receipt opens.
        onRequestClose={opening ? undefined : close}
      >
        {shown ? (
          <Screen testID="tax-receipt-sheet" sheet>
            <TaxReceiptViewer
              recordName={shown.receipt.recordName}
              filename={shown.receipt.filename}
              mimeType={shown.receipt.mimeType}
              state={shown.state}
              opening={opening}
              openError={openError}
              onOpen={open}
              onClose={close}
            />
          </Screen>
        ) : null}
      </SheetModal>
    </>
  );
}
