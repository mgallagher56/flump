import { RECEIPT, receiptTitle } from "@flump/copy/selfAssessment";
import type { TaxRecord } from "@flump/finance-engine";
import { FileText } from "@flump/icons/web";
import { Button, Dialog, Icon, VisuallyHidden, useWhenChanged } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { driveFileViewUrl } from "../../driveReceipts";
import {
  body,
  empty,
  fileActions,
  fileName,
  fileRow,
  footer,
  image,
  preview,
  tile,
} from "./TaxReceiptDialog.styles";

export interface TaxReceiptDialogProps {
  /** The record whose receipt to show, or null when closed. */
  record: TaxRecord | null;
  onClose: () => void;
}

const receiptUrl = (id: string) => `/app/tax/receipts/${encodeURIComponent(id)}`;

/**
 * Shows a stored receipt in one frame: an image as a preview, a PDF (or an image that cannot be
 * shown) as a file tile. Under the frame, the file's name and one action: open the image in a new
 * tab, or download the PDF. Removing a receipt is done in the record's own dialog.
 */
export const TaxReceiptDialog: FC<TaxReceiptDialogProps> = ({ record, onClose }) => {
  const isPdf = record?.receiptMimeType?.includes("pdf") ?? false;
  const [failed, setFailed] = useState(false);
  const recordId = record?.id;
  // A new record gets a fresh try at its preview.
  useWhenChanged(recordId, () => {
    if (recordId !== undefined) {
      setFailed(false);
    }
  });
  const filename = record?.receiptFilename || (isPdf ? "receipt.pdf" : "receipt");
  // The Drive file the receipt was copied from, only when its id has a Drive file id's shape.
  const driveUrl = driveFileViewUrl(record?.receiptDriveFileId);

  return (
    <Dialog
      open={record !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      size="md"
      title={record ? receiptTitle(record.name) : "Receipt"}
      id="tax-receipt-dialog"
    >
      <div className={body()}>
        {record?.hasReceipt ? (
          <>
            <div className={preview()}>
              {isPdf || failed ? (
                <span className={tile()}>
                  <Icon icon={FileText} size="lg" />
                  {isPdf ? RECEIPT.pdfTile : RECEIPT.noPreview}
                </span>
              ) : (
                <img
                  alt={receiptTitle(record.name)}
                  className={image()}
                  src={receiptUrl(record.id)}
                  onError={() => setFailed(true)}
                />
              )}
            </div>
            <div className={fileRow()}>
              <span className={fileName()}>{filename}</span>
              <span className={fileActions()}>
                <Button asChild size="sm" variant="outline">
                  {isPdf ? (
                    <a download={filename} href={receiptUrl(record.id)}>
                      Download PDF
                    </a>
                  ) : (
                    <a href={receiptUrl(record.id)} rel="noopener noreferrer" target="_blank">
                      {RECEIPT.open}
                    </a>
                  )}
                </Button>
                {driveUrl ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={driveUrl} rel="noopener noreferrer" target="_blank">
                      {RECEIPT.openInDrive}
                      <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                    </a>
                  </Button>
                ) : null}
              </span>
            </div>
          </>
        ) : (
          <p className={empty()}>No receipt is saved for this record.</p>
        )}
        <div className={footer()}>
          <Button type="button" variant="outline" onClick={onClose}>
            {RECEIPT.close}
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
