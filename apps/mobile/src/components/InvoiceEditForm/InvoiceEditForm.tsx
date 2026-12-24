import { FIX_FIELDS } from "@flump/copy/accountForms";
import { editInvoiceTitle, INVOICE_EDIT_FORM } from "@flump/copy/invoicing";
import {
  buildUpdateInvoiceRequest,
  hasFieldErrors,
  validateInvoiceFields,
} from "@flump/finance-engine/invoicing";
import type { InvoiceFieldErrors, UpdateInvoicePayload } from "@flump/finance-engine/invoicing";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./InvoiceEditForm.styles";

export interface InvoiceEditFormProps {
  invoiceNumber: string;
  /** The numbers of the person's other invoices, which this one cannot repeat. */
  takenInvoiceNumbers: ReadonlyArray<string>;
  /** The saved draft's values; the VAT rate is shown as typed text, empty for no VAT. */
  initial: { clientName: string; vatRatePct: number | null; notes: string | null };
  saving?: boolean;
  error?: string | null;
  offline?: boolean;
  onSave: (payload: UpdateInvoicePayload) => void;
  onTry?: () => void;
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "invoice-edit-form". */
  testID?: string;
}

/**
 * Edit a draft invoice in a native sheet (E12 S23 PR C): web's four fields, invoice number, client
 * name, VAT rate and notes. Checks and the request body come from `@flump/finance-engine/invoicing`; a value the
 * contract would refuse shows a field line and sends nothing.
 */
export function InvoiceEditForm({
  invoiceNumber,
  takenInvoiceNumbers,
  initial,
  saving = false,
  error = null,
  offline = false,
  onSave,
  onTry,
  onInvalid,
  onCancel,
  testID = "invoice-edit-form",
}: InvoiceEditFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [numberText, setNumberText] = useState(invoiceNumber);
  const [clientName, setClientName] = useState(initial.clientName);
  const [vatRateText, setVatRateText] = useState(
    initial.vatRatePct !== null ? String(initial.vatRatePct) : "",
  );
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<InvoiceFieldErrors>({});
  const [tried, setTried] = useState(false);

  const clearFieldError = (field: keyof InvoiceFieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const submit = () => {
    if (offline || saving) {
      return;
    }
    onTry?.();
    setTried(true);
    const form = {
      invoiceNumber: numberText.trim() === invoiceNumber ? undefined : numberText,
      takenInvoiceNumbers,
      clientName,
      vatRateText,
      notes,
    };
    const errors = validateInvoiceFields(form);
    if (hasFieldErrors(errors)) {
      setFieldErrors(errors);
      onInvalid?.();
      return;
    }
    const payload = buildUpdateInvoiceRequest(form);
    if (!payload) {
      onInvalid?.();
      return;
    }
    setFieldErrors({});
    onSave(payload);
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {editInvoiceTitle(invoiceNumber)}
      </Text>

      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && hasFieldErrors(fieldErrors) ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}

      <FormField label={INVOICE_EDIT_FORM.invoiceNumberLabel} error={fieldErrors.invoiceNumber}>
        <TextField
          value={numberText}
          onChangeText={(text) => {
            setNumberText(text);
            clearFieldError("invoiceNumber");
          }}
          accessibilityLabel={INVOICE_EDIT_FORM.invoiceNumberLabel}
          autoComplete="off"
          testID={`${testID}-number`}
        />
      </FormField>

      <FormField label={INVOICE_EDIT_FORM.clientNameLabel} error={fieldErrors.clientName}>
        <TextField
          value={clientName}
          onChangeText={(text) => {
            setClientName(text);
            clearFieldError("clientName");
          }}
          accessibilityLabel={INVOICE_EDIT_FORM.clientNameLabel}
          autoComplete="off"
          testID={`${testID}-client-name`}
        />
      </FormField>

      <FormField
        label={INVOICE_EDIT_FORM.vatRateLabel}
        hint={INVOICE_EDIT_FORM.vatRateHint}
        error={fieldErrors.vatRate}
      >
        <TextField
          value={vatRateText}
          onChangeText={(text) => {
            setVatRateText(text);
            clearFieldError("vatRate");
          }}
          accessibilityLabel={INVOICE_EDIT_FORM.vatRateLabel}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
          testID={`${testID}-vat-rate`}
        />
      </FormField>

      <FormField label={INVOICE_EDIT_FORM.notesLabel} error={fieldErrors.notes}>
        <TextField
          value={notes}
          onChangeText={(text) => {
            setNotes(text);
            clearFieldError("notes");
          }}
          accessibilityLabel={INVOICE_EDIT_FORM.notesLabel}
          autoComplete="off"
          testID={`${testID}-notes`}
        />
      </FormField>

      <View style={styles.actions}>
        <Button
          label={INVOICE_EDIT_FORM.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={INVOICE_EDIT_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
