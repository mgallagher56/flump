import {
  INVOICE_STATUS_SHOWN,
  INVOICE_STATUS_WARNING,
  invoiceStatusFootnotes,
  invoiceStatusLine,
  invoiceStatusTitle,
  invoiceStatusToggle,
} from "@flump/copy/imports";
import type { ChangeRow } from "@flump/finance-engine/imports";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { REVIEW } from "../../copy/imports";
import { useUkRules } from "../../country/ukRules";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { WarningSheet } from "../WarningSheet/WarningSheet";
import { createStyles } from "./InvoiceStatusSheet.styles";

export interface InvoiceStatusSheetProps {
  visible: boolean;
  /** The ticked, ready invoices to issue or mark as paid. */
  changes: ReadonlyArray<ChangeRow>;
  /** The same save also adds or edits Self Assessment records. */
  taxRecordsToo?: boolean;
  /** The Self Assessment area is on for this person. */
  selfAssessmentAreaOn: boolean;
  /** Goes on with `confirmInvoiceStatus: true`. Only this sheet's confirm calls it. */
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  error?: string | null;
  /** iOS only: called once the sheet has finished closing (`WarningSheet`). */
  onDismiss?: () => void;
  /** Defaults to "invoice-status-sheet". */
  testID?: string;
}

/**
 * The warning before a change set that issues invoices or marks them as paid is saved, as web's
 * `InvoiceStatusDialog` in the same words.
 */
export function InvoiceStatusSheet({
  visible,
  changes,
  taxRecordsToo = false,
  selfAssessmentAreaOn,
  onConfirm,
  onCancel,
  pending = false,
  error = null,
  onDismiss,
  testID = "invoice-status-sheet",
}: InvoiceStatusSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ukRules = useUkRules();
  const [all, setAll] = useState(false);
  const shown = all ? changes : changes.slice(0, INVOICE_STATUS_SHOWN);
  return (
    <WarningSheet
      visible={visible}
      title={invoiceStatusTitle(changes)}
      confirmLabel={INVOICE_STATUS_WARNING.confirm}
      pendingLabel={REVIEW.saving}
      pending={pending}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
      onDismiss={onDismiss}
      testID={testID}
    >
      <Text>{INVOICE_STATUS_WARNING.lead}</Text>
      {shown.map((row) => (
        <View key={row.ref} style={styles.invoice} testID={`${testID}-${row.ref}`}>
          <Text textStyle="heading.sm">{row.title}</Text>
          <Text tabular>{invoiceStatusLine(row, ukRules)}</Text>
        </View>
      ))}
      {changes.length > INVOICE_STATUS_SHOWN ? (
        <Button
          label={invoiceStatusToggle(changes.length, all)}
          variant="ghost"
          flush="wide"
          testID={`${testID}-toggle`}
          onPress={() => setAll(!all)}
        />
      ) : null}
      {invoiceStatusFootnotes(changes, {
        selfAssessmentOn: selfAssessmentAreaOn && ukRules,
        taxRecordsToo,
      }).map((text) => (
        <Text key={text}>{text}</Text>
      ))}
    </WarningSheet>
  );
}
