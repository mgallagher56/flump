import type { BusinessBalance } from "@flump/api-contract";
import { BUSINESS_COST_FORM } from "@flump/copy/business";
import { BUSINESS_BALANCE_FORM as COPY } from "@flump/copy/businessMoney";
import {
  Button,
  controlProps,
  CurrencyInput,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { isFullDate } from "../../business";
import { costForm } from "../BusinessCostDialog/BusinessCostDialog.styles";

export interface BusinessBalanceDialogProps {
  open: boolean;
  /** As it was last typed. Null when there is none yet. */
  balance: BusinessBalance | null;
  /** A new key starts the form again. */
  formKey: string;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  state: SaveState;
  onCancel: () => void;
  /** Null takes the balance away. */
  onSave: (balance: BusinessBalance | null) => void;
}

/** Types what the business has in the bank, and on which day. */
export const BusinessBalanceDialog: FC<BusinessBalanceDialogProps> = ({
  open,
  balance,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-balance-form"
    open={open}
    size="sm"
    title={balance ? COPY.editTitle : COPY.addTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <BalanceForm {...form} balance={balance} key={formKey} onCancel={onCancel} />
  </Dialog>
);

const dateWrong = (date: string, today: string): string | undefined => {
  if (!isFullDate(date)) {
    return COPY.dateMissing;
  }
  return date > today ? COPY.dateAhead : undefined;
};

const BalanceForm: FC<Omit<BusinessBalanceDialogProps, "open" | "formKey">> = ({
  balance,
  today,
  state,
  onCancel,
  onSave,
}) => {
  // Empty and dated today: what is typed now is what the bank says now, not what it said then.
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(today);
  const { formRef, check, shown } = useFormCheck();
  const amountLine = amount === null ? COPY.amountMissing : undefined;
  const dateLine = dateWrong(date, today);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (amount !== null && !dateLine && !state.saving) {
      onSave({ amount, date });
    }
  };

  return (
    <form noValidate ref={formRef} className={costForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(amountLine)}
        hint={COPY.amountHint}
        id="business-balance-amount"
        label={COPY.amount}
      >
        {(field) => (
          <CurrencyInput {...controlProps(field)} value={amount} onValueChange={setAmount} />
        )}
      </FormField>
      <FormField
        required
        error={shown(dateLine)}
        hint={COPY.dateHint}
        id="business-balance-date"
        label={COPY.date}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        )}
      </FormField>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          balance ? (
            <Button
              disabled={state.saving}
              type="button"
              variant="dangerSubtle"
              onClick={() => onSave(null)}
            >
              {COPY.remove}
            </Button>
          ) : undefined
        }
      >
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {BUSINESS_COST_FORM.cancel}
        </Button>
        <Button id="business-balance-save" pending={state.saving} type="submit">
          {BUSINESS_COST_FORM.save}
        </Button>
      </FormActions>
    </form>
  );
};
