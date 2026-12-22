import { RECEIPT } from "@flump/copy/selfAssessment";
import { Camera, FileText, Image as ImageIcon, Upload } from "@flump/icons/web";
import { Button, Icon } from "@repo/ui";
import type { ChangeEvent, FC, ReactNode } from "react";
import { RECEIPT_ACCEPT, RECEIPT_HINT } from "~/containers/tax/receipt-file";
import {
  receiptActions,
  receiptBox,
  receiptChosen,
  receiptHint,
  receiptLabel,
  receiptName,
  uploadLabel,
  uploadRow,
} from "./ReceiptField.styles";

/** What each way of adding a receipt takes, so all of them look and read the same. */
interface ReceiptSourceProps {
  "aria-describedby": string;
  className: string;
  disabled: boolean;
}

export interface ReceiptFieldProps {
  /** Starts each id: "tax-receipt" gives "tax-receipt-upload" and "tax-receipt-remove". */
  idPrefix: string;
  label: string;
  /** The receipt chosen or saved, or null when there is none. */
  filename: string | null;
  mimeType: string | null;
  error?: string | undefined;
  /** A chosen file is being made ready. */
  preparing: boolean;
  /** No other file can be chosen for now. */
  busy: boolean;
  onFile: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
  /** Beside "Remove receipt", such as a link that opens the saved file. */
  action?: ReactNode;
  /** Ways to add a receipt after the device's own two. */
  moreSources?: ((source: ReceiptSourceProps) => ReactNode) | undefined;
  /** Under the receipt. */
  children?: ReactNode;
}

/** The receipt part of a form: choose a file or take a photo, then see its name or take it off. */
export const ReceiptField: FC<ReceiptFieldProps> = ({
  idPrefix,
  label,
  filename,
  mimeType,
  error,
  preparing,
  busy,
  onFile,
  onRemove,
  action,
  moreSources,
  children,
}) => {
  const labelId = `${idPrefix}-label`;
  const errorId = `${idPrefix}-error`;
  const source: ReceiptSourceProps = {
    "aria-describedby": error ? `${labelId} ${errorId}` : labelId,
    className: uploadLabel(),
    disabled: busy,
  };
  const input = {
    accept: RECEIPT_ACCEPT,
    "aria-describedby": source["aria-describedby"],
    "aria-invalid": error ? true : undefined,
    disabled: busy,
    type: "file",
    onChange: onFile,
  };

  return (
    <div className={receiptBox()}>
      <span className={receiptLabel()} id={labelId}>
        {label}
      </span>
      <p className={receiptHint()}>{RECEIPT_HINT}</p>
      {filename ? (
        <div className={receiptChosen()}>
          <span className={receiptName()}>
            <Icon icon={mimeType?.includes("pdf") ? FileText : ImageIcon} size="sm" />
            <span>{filename}</span>
          </span>
          <span className={receiptActions()}>
            {action}
            <Button
              id={`${idPrefix}-remove`}
              size="sm"
              type="button"
              variant="dangerSubtle"
              onClick={onRemove}
            >
              {RECEIPT.remove}
            </Button>
          </span>
        </div>
      ) : (
        <div className={uploadRow()}>
          <label className={source.className}>
            <Icon icon={Upload} size="sm" />
            {RECEIPT.upload}
            <input {...input} id={`${idPrefix}-upload`} />
          </label>
          <label className={source.className}>
            <Icon icon={Camera} size="sm" />
            {RECEIPT.takePhoto}
            <input {...input} capture="environment" />
          </label>
          {moreSources?.(source)}
        </div>
      )}
      {children}
      {/* Always present, so a screen reader hears its text change. */}
      <output className={receiptHint()}>{preparing ? RECEIPT.preparing : ""}</output>
      {error ? (
        <p className={receiptHint()} id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
};
