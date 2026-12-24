import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  createDraftInvoiceTitle,
  DRAFT_INVOICE_FORM,
  ownInvoiceNumberHint,
  paymentTermsLabel,
  vatRateLabel,
} from "@flump/copy/invoicing";
import {
  buildCreateInvoiceRequest,
  filterWorkLogEntries,
  hasFieldErrors,
  invoicingMoneyFractionDigits,
  listClientsToBill,
  pickInvoiceClient,
  previewDraftInvoiceTotals,
  selectUnbilledWorkLogEntries,
  shouldShowDraftVatRow,
  startInvoiceClient,
  validateInvoiceFields,
  workLogClientFilterValue,
} from "@flump/finance-engine/invoicing";
import type {
  CreateInvoicePayload,
  InvoiceFieldErrors,
  InvoicingPageWorkLogEntry,
  WorkLogNarrowing,
} from "@flump/finance-engine/invoicing";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { InvoiceWorkPicker } from "../InvoiceWorkPicker/InvoiceWorkPicker";
import { formatPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./DraftInvoiceForm.styles";

export interface DraftInvoiceFormProps {
  /** The engine's next invoice number from saved settings ("INV-0005"). */
  nextInvoiceNumber: string;
  /** The numbers of the person's invoices, which a typed one cannot repeat. */
  takenInvoiceNumbers: ReadonlyArray<string>;
  entries: ReadonlyArray<InvoicingPageWorkLogEntry>;
  startFrom: WorkLogNarrowing;
  /** Saved VAT number, shown with the VAT row. */
  vatNumber: string | null;
  /** Saved default payment terms in days. */
  paymentTermsDays: number;
  /** Today's Europe/London date, "YYYY-MM-DD". */
  initialIssueDate: string;
  saving?: boolean;
  error?: string | null;
  offline?: boolean;
  onSave: (payload: CreateInvoicePayload) => void;
  onTry?: () => void;
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "draft-invoice-form". */
  testID?: string;
}

const money = (value: number) => formatPounds(value, invoicingMoneyFractionDigits(value));

/**
 * Create a draft invoice from unbilled work log entries, in a native sheet (E12 S23 PR C).
 *
 * The work to bill is picked here, as in web's Create invoice dialog: a client chosen in the filter
 * has their work ticked and their name filled in, and the invoice bills only what is shown. Then
 * web's seven fields (invoice number, client name, email, issue date, address, VAT rate, payment notes), the live
 * totals from the engine's `previewDraftInvoiceTotals`, the VAT number row whenever a VAT rate is
 * typed, and "Payment terms: N days". The VAT rate is never prefilled. Every check and the request
 * body come from `@flump/finance-engine/invoicing`: a value the contract would refuse shows a field
 * line and sends nothing.
 */
export function DraftInvoiceForm({
  nextInvoiceNumber,
  takenInvoiceNumbers,
  entries,
  startFrom,
  vatNumber,
  paymentTermsDays,
  initialIssueDate,
  saving = false,
  error = null,
  offline = false,
  onSave,
  onTry,
  onInvalid,
  onCancel,
  testID = "draft-invoice-form",
}: DraftInvoiceFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [narrow, setNarrow] = useState<Required<WorkLogNarrowing>>(() => ({
    client: startInvoiceClient(entries, startFrom),
    fromDate: startFrom.fromDate ?? "",
    toDate: startFrom.toDate ?? "",
  }));
  const [selectedIds, setSelectedIds] = useState<ReadonlyArray<string>>(
    () => pickInvoiceClient(entries, narrow).workIds ?? [],
  );
  const [typedName, setTypedName] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [issueDate, setIssueDate] = useState<string | null>(initialIssueDate || null);
  const [clientAddress, setClientAddress] = useState("");
  const [vatRateText, setVatRateText] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<InvoiceFieldErrors>({});
  const [dateError, setDateError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const choices = useMemo(() => listClientsToBill(entries), [entries]);
  const { fromDate, toDate } = narrow;
  const client = workLogClientFilterValue(narrow.client, choices);
  const shown = useMemo(
    () => filterWorkLogEntries(entries, "unbilled", "", { client, fromDate, toDate }),
    [entries, client, fromDate, toDate],
  );
  const selectedEntries = useMemo(
    () => selectUnbilledWorkLogEntries(shown, selectedIds),
    [shown, selectedIds],
  );
  const totals = useMemo(
    () => previewDraftInvoiceTotals(selectedEntries, vatRateText),
    [selectedEntries, vatRateText],
  );
  const clientName = typedName ?? pickInvoiceClient(entries, narrow).clientName;
  const noneSelected = selectedEntries.length === 0;

  const clearFieldError = (field: keyof InvoiceFieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const changeFilters = (next: WorkLogNarrowing) => {
    const narrowed = { ...narrow, ...next };
    setNarrow(narrowed);
    if (next.client === undefined) {
      return;
    }
    const picked = pickInvoiceClient(entries, narrowed);
    if (picked.workIds !== null) {
      setSelectedIds(picked.workIds);
    }
    if (typedName === null || typedName.trim() === "") {
      setTypedName(null);
      clearFieldError("clientName");
    }
  };

  const submit = () => {
    if (offline || saving) {
      return;
    }
    onTry?.();
    setTried(true);
    if (noneSelected) {
      onInvalid?.();
      return;
    }
    const form = {
      selectedEntryIds: selectedEntries.map((entry) => entry.id),
      invoiceNumber: invoiceNumber.trim() || undefined,
      takenInvoiceNumbers,
      clientName,
      clientEmail,
      clientAddress,
      issueDate: issueDate ?? "",
      vatRateText,
      notes,
    };
    const nextDateError = issueDate === null ? DRAFT_INVOICE_FORM.issueDateInvalid : null;
    const errors = validateInvoiceFields(form);
    if (nextDateError !== null || hasFieldErrors(errors)) {
      setDateError(nextDateError);
      setFieldErrors(errors);
      onInvalid?.();
      return;
    }
    const payload = buildCreateInvoiceRequest(form);
    if (!payload) {
      onInvalid?.();
      return;
    }
    setDateError(null);
    setFieldErrors({});
    onSave(payload);
  };

  const hasAnyError = dateError !== null || hasFieldErrors(fieldErrors);

  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.summary}>
        <Text accessibilityRole="header" textStyle="heading.md">
          {createDraftInvoiceTitle(invoiceNumber.trim() || nextInvoiceNumber)}
        </Text>
        <Text color="secondary">{DRAFT_INVOICE_FORM.description}</Text>
      </View>

      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && hasAnyError ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}

      <InvoiceWorkPicker
        shown={shown}
        selected={selectedEntries}
        onSelect={setSelectedIds}
        filters={{ client, fromDate, toDate }}
        choices={choices}
        onFiltersChange={changeFilters}
        missing={tried}
        testID={`${testID}-work`}
      />

      <FormField
        label={DRAFT_INVOICE_FORM.invoiceNumberLabel}
        hint={ownInvoiceNumberHint(nextInvoiceNumber)}
        error={fieldErrors.invoiceNumber}
      >
        <TextField
          value={invoiceNumber}
          onChangeText={(text) => {
            setInvoiceNumber(text);
            clearFieldError("invoiceNumber");
          }}
          accessibilityLabel={DRAFT_INVOICE_FORM.invoiceNumberLabel}
          autoComplete="off"
          testID={`${testID}-number`}
        />
      </FormField>

      <FormField
        label={DRAFT_INVOICE_FORM.clientNameLabel}
        hint={DRAFT_INVOICE_FORM.clientNameHint}
        error={fieldErrors.clientName}
      >
        <TextField
          value={clientName}
          onChangeText={(text) => {
            setTypedName(text);
            clearFieldError("clientName");
          }}
          accessibilityLabel={DRAFT_INVOICE_FORM.clientNameLabel}
          autoComplete="off"
          testID={`${testID}-client-name`}
        />
      </FormField>

      <FormField
        label={DRAFT_INVOICE_FORM.clientEmailLabel}
        hint={DRAFT_INVOICE_FORM.clientEmailHint}
        error={fieldErrors.clientEmail}
      >
        <TextField
          value={clientEmail}
          onChangeText={(text) => {
            setClientEmail(text);
            clearFieldError("clientEmail");
          }}
          accessibilityLabel={DRAFT_INVOICE_FORM.clientEmailLabel}
          autoComplete="off"
          keyboardType="email-address"
          inputMode="email"
          testID={`${testID}-client-email`}
        />
      </FormField>

      <FormField label={DRAFT_INVOICE_FORM.issueDateLabel} error={dateError}>
        <DateField
          label={DRAFT_INVOICE_FORM.issueDateLabel}
          value={initialIssueDate}
          clearable={false}
          onValueChange={({ iso }) => {
            setIssueDate(iso);
            if (dateError !== null) {
              setDateError(null);
            }
          }}
          testID={`${testID}-issue-date`}
        />
      </FormField>

      <FormField
        label={DRAFT_INVOICE_FORM.clientAddressLabel}
        hint={DRAFT_INVOICE_FORM.clientAddressHint}
        error={fieldErrors.clientAddress}
      >
        <TextField
          value={clientAddress}
          onChangeText={(text) => {
            setClientAddress(text);
            clearFieldError("clientAddress");
          }}
          accessibilityLabel={DRAFT_INVOICE_FORM.clientAddressLabel}
          autoComplete="off"
          testID={`${testID}-client-address`}
        />
      </FormField>

      <FormField
        label={DRAFT_INVOICE_FORM.vatRateLabel}
        hint={DRAFT_INVOICE_FORM.vatRateHint}
        error={fieldErrors.vatRate}
      >
        <TextField
          value={vatRateText}
          onChangeText={(text) => {
            setVatRateText(text);
            clearFieldError("vatRate");
          }}
          accessibilityLabel={DRAFT_INVOICE_FORM.vatRateLabel}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
          testID={`${testID}-vat-rate`}
        />
      </FormField>

      <FormField
        label={DRAFT_INVOICE_FORM.notesLabel}
        hint={DRAFT_INVOICE_FORM.notesHint}
        error={fieldErrors.notes}
      >
        <TextField
          value={notes}
          onChangeText={(text) => {
            setNotes(text);
            clearFieldError("notes");
          }}
          accessibilityLabel={DRAFT_INVOICE_FORM.notesLabel}
          autoComplete="off"
          testID={`${testID}-notes`}
        />
      </FormField>

      <View style={styles.totals} testID={`${testID}-totals`}>
        <TotalRow
          label={DRAFT_INVOICE_FORM.subtotal}
          value={money(totals.subtotal)}
          styles={styles}
          testID={`${testID}-subtotal`}
        />
        {shouldShowDraftVatRow(totals) && totals.vatRatePct !== null ? (
          <>
            <TotalRow
              label={DRAFT_INVOICE_FORM.vatNumber}
              value={vatNumber ?? DRAFT_INVOICE_FORM.notSet}
              styles={styles}
              testID={`${testID}-vat-number`}
            />
            <TotalRow
              label={vatRateLabel(totals.vatRatePct)}
              value={money(totals.vatAmount)}
              styles={styles}
              testID={`${testID}-vat`}
            />
          </>
        ) : null}
        <TotalRow
          label={DRAFT_INVOICE_FORM.total}
          value={money(totals.total)}
          styles={styles}
          testID={`${testID}-total`}
        />
      </View>

      <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-terms`}>
        {paymentTermsLabel(paymentTermsDays)}
      </Text>

      <View style={styles.actions}>
        <Button
          label={DRAFT_INVOICE_FORM.submit}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={DRAFT_INVOICE_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

function TotalRow({
  label,
  value,
  styles,
  testID,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
  testID: string;
}) {
  return (
    <View style={styles.totalRow} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text textStyle="body.sm" color="secondary" wholeWords>
        {label}
      </Text>
      <Text textStyle="label.md" tabular style={styles.figure} testID={testID}>
        {value}
      </Text>
    </View>
  );
}
