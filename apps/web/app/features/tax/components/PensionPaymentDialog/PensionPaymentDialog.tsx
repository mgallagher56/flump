import { PENSION_PAYMENT_FORM, pensionTopUpLine } from "@flump/copy/pensionPayments";
import { RECORD_FORM } from "@flump/copy/selfAssessment";
import {
  getTaxYearForRecordDate,
  linkableAccountsFor,
  linkFits,
  pensionPaymentWithTopUp,
} from "@flump/finance-engine";
import type { TaxAccount } from "@flump/finance-engine";
import {
  Button,
  CurrencyInput,
  controlProps,
  DatePicker,
  Dialog,
  FormActions,
  FormField,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { optionValue } from "~/utils/optionValue";
import {
  EARLIEST_RECORD_DATE,
  LATEST_RECORD_DATE,
  RECORD_DATE_RANGE_ERROR,
} from "../../recordDates";
import { FREQUENCY_OPTIONS } from "../../tax-labels";
import type { TaxRecordDraft } from "../TaxRecordDialog/TaxRecordDialog";
import { fieldRow, form, line } from "./PensionPaymentDialog.styles";

export interface PensionPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "add" | "edit";
  /** A tax record draft with the pension payment category. */
  initial: TaxRecordDraft;
  /** The person's accounts: a payment can be linked to a pension account. */
  accounts?: ReadonlyArray<TaxAccount>;
  onSave: (draft: TaxRecordDraft) => void;
  /** Why the last save failed, shown inside the dialog. */
  saveError?: string | null;
  /** An earlier save landed after all, so this form cannot save again. */
  saveBlocked?: boolean;
  pending?: boolean;
}

const inRange = (date: string) => date >= EARLIEST_RECORD_DATE && date <= LATEST_RECORD_DATE;

/** The top-up for what is typed, at the rate of the tax year it is paid in; null with no amount. */
const topUpLine = ({ amount, date }: TaxRecordDraft): string | null =>
  amount !== null && amount > 0 && inRange(date)
    ? pensionTopUpLine(amount, pensionPaymentWithTopUp(amount, getTaxYearForRecordDate(date)))
    : null;

/**
 * Add or edit a payment into the person's own pension or SIPP. It is a tax record like any other,
 * so it saves through the record editor; this form asks only what such a payment needs and shows
 * the provider's top-up as the amount is typed.
 */
export const PensionPaymentDialog: FC<PensionPaymentDialogProps> = ({
  open,
  onOpenChange,
  mode,
  initial,
  accounts = [],
  onSave,
  saveError = null,
  saveBlocked = false,
  pending = false,
}) => {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  // The dialog stays mounted: a new record to edit or add starts the form again.
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setDraft(initial);
    setTried(false);
  }
  const set = <K extends keyof TaxRecordDraft>(key: K, value: TaxRecordDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const errors = {
    name: draft.name.trim() ? undefined : RECORD_FORM.nameMissing,
    amount: draft.amount !== null && draft.amount > 0 ? undefined : RECORD_FORM.amountMissing,
    date: !draft.date
      ? RECORD_FORM.dateMissing
      : inRange(draft.date)
        ? undefined
        : RECORD_DATE_RANGE_ERROR,
  };
  const shown = (error: string | undefined) => (tried ? error : undefined);

  const pots = linkableAccountsFor(draft.source, accounts, draft.category);
  const linkedAccountId =
    draft.accountId && linkFits(draft.source, draft.accountId, accounts, draft.category)
      ? draft.accountId
      : "";
  const oneOff = draft.frequency === "one-off";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pending || saveBlocked) {
      return;
    }
    setTried(true);
    if (errors.name || errors.amount || errors.date) {
      return;
    }
    onSave({
      ...draft,
      name: draft.name.trim(),
      endDate: oneOff ? "" : draft.endDate,
      accountId: linkedAccountId || null,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={mode === "edit" ? PENSION_PAYMENT_FORM.editTitle : PENSION_PAYMENT_FORM.addTitle}
      description={PENSION_PAYMENT_FORM.description}
      id="pension-payment-dialog"
    >
      <form className={form()} noValidate onSubmit={submit}>
        <div className={fieldRow()}>
          <FormField
            label={PENSION_PAYMENT_FORM.amount}
            hint={
              draft.frequency === "one-off"
                ? PENSION_PAYMENT_FORM.amountHint
                : PENSION_PAYMENT_FORM.amountHintEach
            }
            required
            error={shown(errors.amount)}
          >
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                value={draft.amount}
                onValueChange={(v) => set("amount", v)}
              />
            )}
          </FormField>
          <FormField label={RECORD_FORM.frequency}>
            {(field) => (
              <Select
                id={field.id}
                aria-describedby={field.describedBy}
                value={draft.frequency}
                options={FREQUENCY_OPTIONS}
                onChange={(e) => {
                  const frequency = optionValue(FREQUENCY_OPTIONS, e.target.value);
                  if (frequency) {
                    set("frequency", frequency);
                  }
                }}
              />
            )}
          </FormField>
        </div>
        {/* Always on the page, so a screen reader hears the line change. */}
        <p aria-atomic="true" aria-live="polite" className={line()}>
          {topUpLine(draft)}
        </p>
        <div className={fieldRow()}>
          <FormField
            label={oneOff ? RECORD_FORM.date : RECORD_FORM.firstPayment}
            required
            error={shown(errors.date)}
          >
            {(field) => (
              <DatePicker
                {...controlProps(field)}
                clearable={false}
                max={LATEST_RECORD_DATE}
                min={EARLIEST_RECORD_DATE}
                value={draft.date}
                onValueChange={(next) => set("date", next)}
              />
            )}
          </FormField>
          {oneOff ? null : (
            <FormField label={RECORD_FORM.endDate} hint={RECORD_FORM.endDateHint}>
              {(field) => (
                <DatePicker
                  {...controlProps(field)}
                  value={draft.endDate}
                  onValueChange={(next) => set("endDate", next)}
                />
              )}
            </FormField>
          )}
        </div>
        {pots.length > 0 ? (
          <FormField label={PENSION_PAYMENT_FORM.account} hint={PENSION_PAYMENT_FORM.accountHint}>
            {(field) => (
              <Select
                id={field.id}
                aria-describedby={field.describedBy}
                value={linkedAccountId}
                onChange={(e) => set("accountId", e.target.value || null)}
              >
                <option value="">{RECORD_FORM.notLinked}</option>
                {pots.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name?.trim() || RECORD_FORM.unnamedAccount}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        ) : null}
        <FormField label={RECORD_FORM.name} required error={shown(errors.name)}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              value={draft.name}
              onChange={(e) => set("name", e.target.value)}
            />
          )}
        </FormField>
        {saveError ? (
          <p className={line()} role="alert">
            {saveError}
          </p>
        ) : null}
        <FormActions>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {RECORD_FORM.cancel}
          </Button>
          <Button type="submit" variant="primary" disabled={saveBlocked} pending={pending}>
            {mode === "edit" ? RECORD_FORM.save : PENSION_PAYMENT_FORM.add}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
