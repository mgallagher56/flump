import type { BusinessCostDto, SaveBusinessCostRequest } from "@flump/api-contract";
import {
  BUSINESS_COST_FORM as COPY,
  BUSINESS_FREQUENCY,
  BUSINESS_STATUS,
} from "@flump/copy/business";
import {
  Button,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  PercentInput,
  SegmentedControl,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { PriceFields } from "~/components/dialogs/PriceFields/PriceFields";
import { fieldPair } from "~/components/dialogs/PriceFields/PriceFields.styles";
import { usePrice } from "~/components/dialogs/PriceFields/usePrice";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { costForm } from "./BusinessCostDialog.styles";

export interface BusinessCostDialogProps {
  open: boolean;
  /** The cost to edit, or "new" to add one. */
  cost: BusinessCostDto | "new";
  /** A new key starts the form again. */
  formKey: string;
  /** The person's own currency. */
  currency: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (cost: SaveBusinessCostRequest) => void;
  onDelete: () => void;
}

/** Adds or changes a cost. A name, an amount and Save are enough for most. */
export const BusinessCostDialog: FC<BusinessCostDialogProps> = ({
  open,
  cost,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-cost"
    open={open}
    title={cost === "new" ? COPY.addTitle : COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <CostForm {...form} cost={cost} key={formKey} onCancel={onCancel} />
  </Dialog>
);

type Frequency = SaveBusinessCostRequest["frequency"];
const FREQUENCIES: ReadonlyArray<Frequency> = ["monthly", "yearly", "once", "as-you-go"];
const STATUSES = ["active", "planned", "ended"] as const;

const CostForm: FC<Omit<BusinessCostDialogProps, "open" | "formKey">> = ({
  cost,
  currency,
  state,
  onCancel,
  onSave,
  onDelete,
}) => {
  const saved = cost === "new" ? null : cost;
  const [name, setName] = useState(saved?.name ?? "");
  const [paidTo, setPaidTo] = useState(saved?.paidTo ?? "");
  const [frequency, setFrequency] = useState<Frequency>(saved?.frequency ?? "monthly");
  const [status, setStatus] = useState(saved?.status ?? "active");
  const [dueDate, setDueDate] = useState(saved?.dueDate ?? "");
  const [share, setShare] = useState<number | null>(saved?.sharePercent ?? null);
  const [notes, setNotes] = useState(saved?.notes ?? "");
  const asYouGo = frequency === "as-you-go";
  const price = usePrice({ ownCurrency: currency, saved, optional: asYouGo });
  const { formRef, check, shown } = useFormCheck();

  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  // A date box can hold a year of five or six digits, which no date here can be.
  const dateLine =
    dueDate === "" || /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? undefined : COPY.dateWrong;
  const shareLine =
    share === null || (Number.isInteger(share) && share >= 1 && share <= 99)
      ? undefined
      : COPY.shareWrong;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (state.saving || nameLine || dateLine || shareLine || !price.ready) {
      return;
    }
    onSave({
      name: name.trim(),
      paidTo: paidTo.trim() || null,
      amount: price.amount,
      original: price.original,
      frequency,
      status,
      dueDate: dueDate || null,
      sharePercent: share,
      notes: notes.trim() || null,
    });
  };

  return (
    <form noValidate ref={formRef} className={costForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(nameLine)}
        hint={COPY.nameHint}
        id="business-cost-name"
        label={COPY.name}
      >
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
      <PriceFields
        amountHint={asYouGo ? COPY.amountOptional : undefined}
        chargedHint={COPY.chargedHint}
        idPrefix="business-cost"
        price={price}
        shown={shown}
      />
      <div className={fieldPair()}>
        <FormField id="business-cost-frequency" label={COPY.frequency}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={FREQUENCIES.map((value) => ({ value, label: BUSINESS_FREQUENCY[value] }))}
              value={frequency}
              onChange={(e) =>
                setFrequency(FREQUENCIES.find((f) => f === e.target.value) ?? frequency)
              }
            />
          )}
        </FormField>
        <FormField
          error={shown(dateLine)}
          hint={frequency === "monthly" || frequency === "yearly" ? COPY.dateRepeats : undefined}
          id="business-cost-date"
          label={COPY.date}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          )}
        </FormField>
      </div>
      <SegmentedControl
        legend={COPY.status}
        options={STATUSES.map((value) => ({ value, label: BUSINESS_STATUS[value] }))}
        value={status}
        onValueChange={setStatus}
      />
      <div className={fieldPair()}>
        <FormField hint={COPY.paidToHint} id="business-cost-paid-to" label={COPY.paidTo}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              maxLength={120}
              value={paidTo}
              onChange={(e) => setPaidTo(e.target.value)}
            />
          )}
        </FormField>
        <FormField
          error={shown(shareLine)}
          hint={COPY.shareHint}
          id="business-cost-share"
          label={COPY.share}
        >
          {(field) => (
            <PercentInput {...controlProps(field)} value={share} onValueChange={setShare} />
          )}
        </FormField>
      </div>
      <FormField id="business-cost-notes" label={COPY.notes}>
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
          {COPY.cancel}
        </Button>
        <Button id="business-cost-save" pending={state.saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
