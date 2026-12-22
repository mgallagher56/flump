import type { AddSplitPaymentRequest, SplitPersonDto } from "@flump/api-contract";
import {
  amountProblem,
  SPLIT_PAYMENT_FORM as COPY,
  splitPersonName as nameOf,
} from "@flump/copy/splitCosts";
import { currencySymbol } from "@flump/format";
import {
  Button,
  controlProps,
  CurrencyInput,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { dateProblem } from "../../splitCosts";
import { paymentForm } from "./PaymentDialog.styles";

/** What the form starts with: a line of the settling list, or two people and no amount. */
export interface PaymentDraft {
  from: string;
  to: string;
  amount: number | null;
}

export interface PaymentDialogProps {
  draft: PaymentDraft | null;
  people: ReadonlyArray<SplitPersonDto>;
  currency: string;
  today: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (payment: Omit<AddSplitPaymentRequest, "id">) => void;
}

/** Records money one person has given another. The amount can be changed, as people pay in parts. */
export const PaymentDialog: FC<PaymentDialogProps> = ({ draft, onCancel, ...form }) => (
  <Dialog
    description={COPY.description}
    id="split-payment"
    open={draft !== null}
    size="sm"
    title={COPY.title}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    {draft ? <PaymentForm {...form} draft={draft} onCancel={onCancel} /> : null}
  </Dialog>
);

const PaymentForm: FC<PaymentDialogProps & { draft: PaymentDraft }> = ({
  draft,
  people,
  currency,
  today,
  state,
  onCancel,
  onSave,
}) => {
  const [from, setFrom] = useState(draft.from);
  const [to, setTo] = useState(draft.to);
  const [amount, setAmount] = useState(draft.amount);
  const [date, setDate] = useState(today);
  const { formRef, check, shown } = useFormCheck();
  const options = people.map((p) => ({ value: p.id, label: nameOf(p) }));
  const amountLine = amountProblem(amount);
  const samePerson = from === to ? COPY.samePerson : undefined;
  const dateLine = dateProblem(date);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (amount !== null && !amountLine && !samePerson && !dateLine) {
      onSave({ from, to, amount, date });
    }
  };

  return (
    <form noValidate ref={formRef} className={paymentForm()} onSubmit={submit}>
      <FormField id="split-payment-from" label={COPY.from}>
        {(field) => (
          <Select
            {...controlProps(field)}
            options={options}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        )}
      </FormField>
      <FormField error={shown(samePerson)} id="split-payment-to" label={COPY.to}>
        {(field) => (
          <Select
            {...controlProps(field)}
            options={options}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        )}
      </FormField>
      <FormField required error={shown(amountLine)} id="split-payment-amount" label={COPY.amount}>
        {(field) => (
          <CurrencyInput
            {...controlProps(field)}
            prefix={currencySymbol(currency)}
            value={amount}
            onValueChange={setAmount}
          />
        )}
      </FormField>
      <FormField required error={shown(dateLine)} id="split-payment-date" label={COPY.date}>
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
      <FormActions>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {COPY.cancel}
        </Button>
        <Button pending={state.saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
