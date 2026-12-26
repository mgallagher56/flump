import type { BusinessMoneyInDto, SaveBusinessMoneyInRequest } from "@flump/api-contract";
import { BUSINESS_COST_FORM } from "@flump/copy/business";
import { BUSINESS_MONEY_FORM as COPY, BUSINESS_MONEY_KIND } from "@flump/copy/businessMoney";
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
import { fieldPair } from "~/components/dialogs/PriceFields/PriceFields.styles";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { isFullDate } from "../../business";
import { costForm } from "../BusinessCostDialog/BusinessCostDialog.styles";

export interface BusinessMoneyInDialogProps {
  open: boolean;
  /** The record to edit, or "new" to add one. */
  moneyIn: BusinessMoneyInDto | "new";
  /** A new key starts the form again. */
  formKey: string;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (moneyIn: SaveBusinessMoneyInRequest) => void;
  onDelete: () => void;
}

/** Adds or changes money that came into the business. */
export const BusinessMoneyInDialog: FC<BusinessMoneyInDialogProps> = ({
  open,
  moneyIn,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-money-in-form"
    open={open}
    title={moneyIn === "new" ? COPY.addTitle : COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <MoneyInForm {...form} key={formKey} moneyIn={moneyIn} onCancel={onCancel} />
  </Dialog>
);

const KINDS = ["sales", "owner", "other"] as const;

const MoneyInForm: FC<Omit<BusinessMoneyInDialogProps, "open" | "formKey">> = ({
  moneyIn,
  today,
  state,
  onCancel,
  onSave,
  onDelete,
}) => {
  const saved = moneyIn === "new" ? null : moneyIn;
  const [name, setName] = useState(saved?.name ?? "");
  const [amount, setAmount] = useState<number | null>(saved?.amount ?? null);
  const [receivedOn, setReceivedOn] = useState(saved?.receivedOn ?? today);
  const [kind, setKind] = useState(saved?.kind ?? "sales");
  const [notes, setNotes] = useState(saved?.notes ?? "");
  const { formRef, check, shown } = useFormCheck();

  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const amountLine = amount !== null && amount > 0 ? undefined : COPY.amountMissing;
  const dateLine = isFullDate(receivedOn) ? undefined : COPY.receivedOnMissing;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (state.saving || nameLine || dateLine || amountLine || amount === null) {
      return;
    }
    onSave({ name: name.trim(), amount, receivedOn, kind, notes: notes.trim() || null });
  };

  return (
    <form noValidate ref={formRef} className={costForm()} onSubmit={submit}>
      <FormField required error={shown(nameLine)} id="business-money-in-name" label={COPY.name}>
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="off"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>
      <div className={fieldPair()}>
        <FormField
          required
          error={shown(amountLine)}
          id="business-money-in-amount"
          label={COPY.amount}
        >
          {(field) => (
            <CurrencyInput {...controlProps(field)} value={amount} onValueChange={setAmount} />
          )}
        </FormField>
        <FormField
          required
          error={shown(dateLine)}
          id="business-money-in-date"
          label={COPY.receivedOn}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={receivedOn}
              onChange={(e) => setReceivedOn(e.target.value)}
            />
          )}
        </FormField>
      </div>
      <FormField id="business-money-in-kind" label={COPY.kind}>
        {(field) => (
          <Select
            {...controlProps(field)}
            options={KINDS.map((value) => ({ value, label: BUSINESS_MONEY_KIND[value] }))}
            value={kind}
            onChange={(e) => setKind(KINDS.find((k) => k === e.target.value) ?? kind)}
          />
        )}
      </FormField>
      <FormField id="business-money-in-notes" label={BUSINESS_COST_FORM.notes}>
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="off"
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        )}
      </FormField>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          saved ? (
            <Button disabled={state.saving} type="button" variant="dangerSubtle" onClick={onDelete}>
              {COPY.delete}
            </Button>
          ) : undefined
        }
      >
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {BUSINESS_COST_FORM.cancel}
        </Button>
        <Button id="business-money-in-save" pending={state.saving} type="submit">
          {BUSINESS_COST_FORM.save}
        </Button>
      </FormActions>
    </form>
  );
};
