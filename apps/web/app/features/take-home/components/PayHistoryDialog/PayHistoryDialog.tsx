import {
  monthNeededLabel,
  PAY_HISTORY,
  PAY_HISTORY_FORM as COPY,
  PAY_KIND_OPTIONS,
  PAY_MONTH_PROBLEMS,
  payWithUnit,
} from "@flump/copy/payHistory";
import {
  MAX_HOURLY_RATE,
  pastMonthYears,
  payMonthProblem,
  pickPastMonth,
  withMonthGiven,
} from "@flump/finance-engine";
import type { PayHistoryPage, PayHistoryRow, SavedPay } from "@flump/finance-engine";
import {
  Button,
  controlProps,
  CurrencyInput,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  Select,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { MonthYearField } from "~/components/forms/MonthYearField/MonthYearField";
import { useFormCheck } from "~/hooks/useFormCheck";
import { optionValue } from "~/utils/optionValue";
import { payForm, payFormNote } from "./PayHistoryDialog.styles";

/** The most a salary or a month's take-home can be. */
const MAX_PAY = 100_000_000;

interface PayHistoryAnswer {
  pay: SavedPay;
  month: string;
  /** The month for `page.monthNeeded`, when it was asked. */
  neededMonth: string | null;
}

export interface PayHistoryDialogProps {
  /** The row to change, "new" for earlier pay, or null while closed. */
  target: PayHistoryRow | "new" | null;
  page: PayHistoryPage;
  /** "YYYY-MM". */
  thisMonth: string;
  /** False outside the UK, where the only pay kept is the typed take-home. */
  ukRules: boolean;
  /** Throws what to tell the person when it could not be saved. */
  onSave: (target: PayHistoryRow | "new", answer: PayHistoryAnswer) => Promise<void>;
  onRemove: (row: PayHistoryRow) => void;
  onClose: () => void;
}

/** Adds earlier pay, or changes a saved one. The pay held now takes only the month it began. */
export const PayHistoryDialog: FC<PayHistoryDialogProps> = ({ target, onClose, ...form }) => (
  <Dialog
    id="pay-history"
    open={target !== null}
    size="sm"
    title={target === "new" ? PAY_HISTORY.add : target?.current ? COPY.monthTitle : COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onClose();
      }
    }}
  >
    {target ? (
      <PayForm
        {...form}
        key={target === "new" ? "new" : target.id}
        target={target}
        onClose={onClose}
      />
    ) : null}
  </Dialog>
);

function problemOf(value: string | null, over: Parameters<typeof payMonthProblem>[1]) {
  const problem = payMonthProblem(value, over);
  return problem ? PAY_MONTH_PROBLEMS[problem] : undefined;
}

type PayFormProps = Omit<PayHistoryDialogProps, "target"> & { target: PayHistoryRow | "new" };

const PayForm: FC<PayFormProps> = ({
  target,
  page,
  thisMonth,
  ukRules,
  onSave,
  onRemove,
  onClose,
}) => {
  const row = target === "new" ? null : target;
  const current = row?.current ?? false;
  const needed = row ? null : page.monthNeeded;
  const [neededMonth, setNeededMonth] = useState<string | null>(null);
  const [kind, setKind] = useState(
    row?.kind ?? (ukRules ? (page.now?.pay.kind ?? "salary") : "take_home"),
  );
  const [amount, setAmount] = useState<number | null>(row?.amount ?? null);
  const [month, setMonth] = useState<string | null>(row?.startMonth ?? null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { formRef, check, shown } = useFormCheck();

  const neededLine = needed
    ? problemOf(neededMonth, {
        rows: page.rows,
        id: needed.id,
        current: needed.current,
        thisMonth,
      })
    : undefined;
  const monthLine = problemOf(month, {
    rows: needed ? withMonthGiven(page.rows, needed, neededMonth) : page.rows,
    id: row?.id ?? null,
    current,
    thisMonth,
  });
  const amountLine =
    amount === null || amount <= 0
      ? COPY.amountMissing
      : amount > (kind === "hourly" ? MAX_HOURLY_RATE : MAX_PAY)
        ? COPY.amountTooHigh
        : undefined;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (saving || neededLine || monthLine || amountLine || month === null || amount === null) {
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await onSave(target, { pay: { kind, amount }, month, neededMonth });
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : COPY.saveFailed);
      setSaving(false);
    }
  };

  const monthField = {
    emptyLabel: COPY.chooseMonth,
    years: pastMonthYears(thisMonth),
  };
  return (
    <form noValidate ref={formRef} className={payForm()} onSubmit={(event) => void submit(event)}>
      {row && current ? (
        <p className={payFormNote()}>
          {payWithUnit(row)}. {COPY.currentNote}
        </p>
      ) : null}
      {needed ? (
        <MonthYearField
          {...monthField}
          error={shown(neededLine)}
          id="pay-needed"
          label={monthNeededLabel(needed)}
          pick={(next) => pickPastMonth(next, neededMonth, thisMonth)}
          value={neededMonth}
          onChange={setNeededMonth}
        />
      ) : null}
      {current ? null : (
        <>
          {ukRules ? (
            <FormField id="pay-history-kind" label={COPY.kind}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  data-testid="pay-history-kind"
                  options={PAY_KIND_OPTIONS}
                  value={kind}
                  onChange={(event) =>
                    setKind(optionValue(PAY_KIND_OPTIONS, event.target.value) ?? kind)
                  }
                />
              )}
            </FormField>
          ) : null}
          <FormField
            required
            error={shown(amountLine)}
            id="pay-history-amount"
            label={COPY.amount[kind]}
          >
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                data-testid="pay-history-amount"
                min={0}
                value={amount}
                onValueChange={setAmount}
              />
            )}
          </FormField>
        </>
      )}
      <MonthYearField
        {...monthField}
        error={shown(monthLine)}
        id="pay-history"
        label={COPY.paidFrom}
        pick={(next) => pickPastMonth(next, month, thisMonth)}
        value={month}
        onChange={setMonth}
      />
      {message ? <InlineAlert tone="danger">{message}</InlineAlert> : null}
      <FormActions
        leading={
          row && !current ? (
            <Button
              disabled={saving}
              type="button"
              variant="dangerSubtle"
              onClick={() => onRemove(row)}
            >
              {COPY.remove}
            </Button>
          ) : undefined
        }
      >
        <Button disabled={saving} type="button" variant="ghost" onClick={onClose}>
          {COPY.cancel}
        </Button>
        <Button data-testid="pay-history-save" id="pay-history-save" pending={saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
