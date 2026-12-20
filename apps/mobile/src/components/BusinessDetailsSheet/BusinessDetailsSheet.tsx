import {
  businessDetailFields,
  formatReviewValue,
  paymentDetailFields,
} from "@flump/finance-engine/imports";
import type { ChangeField, ChangeRow } from "@flump/finance-engine/imports";
import { useMemo } from "react";
import { View } from "react-native";
import {
  AFTER_COLUMN,
  BUSINESS_CONFIRM_LABEL,
  BUSINESS_DIALOG_CHECK,
  BUSINESS_DIALOG_LEAD,
  BUSINESS_DIALOG_TITLE,
  BUSINESS_DIALOG_UNDO,
  BUSINESS_TABLE_CAPTION,
  emptyValueLabel,
  paymentDetailsNote,
  REVIEW,
  reviewFieldLabel,
} from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { ReviewFieldRow } from "../ReviewFieldRow/ReviewFieldRow";
import { Text } from "../Text/Text";
import { WarningSheet } from "../WarningSheet/WarningSheet";
import { createStyles } from "./BusinessDetailsSheet.styles";

export interface BusinessDetailsSheetProps {
  visible: boolean;
  /** The ticked, ready changes to the business details. */
  changes: ReadonlyArray<ChangeRow>;
  /** Goes on with `confirmBusinessDetails: true`. Only this sheet's confirm calls it. */
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  error?: string | null;
  /** iOS only: called once the sheet has finished closing (`WarningSheet`). */
  onDismiss?: () => void;
  /** Defaults to "business-details-sheet". */
  testID?: string;
}

const shown = (kind: string, field: ChangeField, side: "before" | "after") =>
  formatReviewValue(field[side], field.format, emptyValueLabel(kind, field.name));

/**
 * The warning before a change set that changes the business name, email, address or VAT number is
 * saved (owner decision, 11 December 2026), as web's `BusinessDetailsDialog` in the same words:
 * every invoice prints them, issued and sent ones included, and an AI connection proposed the
 * change. It shows each value now and after as plain text, and repeats the review's note when a
 * staged value looks like bank details. Undo puts the details back; it cannot recall printed copies.
 */
export function BusinessDetailsSheet({
  visible,
  changes,
  onConfirm,
  onCancel,
  pending = false,
  error = null,
  onDismiss,
  testID = "business-details-sheet",
}: BusinessDetailsSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <WarningSheet
      visible={visible}
      title={BUSINESS_DIALOG_TITLE}
      confirmLabel={BUSINESS_CONFIRM_LABEL}
      pendingLabel={REVIEW.saving}
      pending={pending}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
      onDismiss={onDismiss}
      testID={testID}
    >
      <Text>{BUSINESS_DIALOG_LEAD}</Text>
      <Text>{BUSINESS_DIALOG_CHECK}</Text>
      {changes.map((row) => {
        const payment = paymentDetailFields(row);
        return (
          <View
            accessibilityLabel={BUSINESS_TABLE_CAPTION}
            key={row.ref}
            style={styles.values}
            testID={`${testID}-${row.ref}`}
          >
            {payment.length > 0 ? <Text>{paymentDetailsNote(payment)}</Text> : null}
            {businessDetailFields(row).map((field) => (
              <ReviewFieldRow
                key={field.name}
                label={reviewFieldLabel(row.kind, field.name)}
                now={shown(row.kind, field, "before")}
                after={shown(row.kind, field, "after")}
                afterLabel={AFTER_COLUMN}
                testID={`${testID}-${row.ref}-${field.name}`}
              />
            ))}
          </View>
        );
      })}
      <Text>{BUSINESS_DIALOG_UNDO}</Text>
    </WarningSheet>
  );
}
