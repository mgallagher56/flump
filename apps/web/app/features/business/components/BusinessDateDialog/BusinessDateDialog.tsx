import type { BusinessDateDto, SaveBusinessDateRequest } from "@flump/api-contract";
import { BUSINESS_COST_FORM } from "@flump/copy/business";
import { BUSINESS_DATE_FORM as COPY, BUSINESS_REPEATS } from "@flump/copy/businessMoney";
import type { BusinessDateStarter } from "@flump/copy/businessMoney";
import { keptDoneOn } from "@flump/finance-engine/business-money";
import {
  Button,
  controlProps,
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

export interface BusinessDateDialogProps {
  open: boolean;
  /** The date to edit, or "new" to add one. */
  date: BusinessDateDto | "new";
  /** A common date to start a new one from. */
  starter?: BusinessDateStarter;
  /** A new key starts the form again. */
  formKey: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (date: SaveBusinessDateRequest) => void;
  onDelete: () => void;
}

/** Adds or changes a deadline. The person types when it falls: Flump never works that out. */
export const BusinessDateDialog: FC<BusinessDateDialogProps> = ({
  open,
  date,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-date"
    open={open}
    title={date === "new" ? COPY.addTitle : COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <DateForm {...form} date={date} key={formKey} onCancel={onCancel} />
  </Dialog>
);

const REPEATS = ["never", "monthly", "quarterly", "yearly"] as const;

const DateForm: FC<Omit<BusinessDateDialogProps, "open" | "formKey">> = ({
  date,
  starter,
  state,
  onCancel,
  onSave,
  onDelete,
}) => {
  const saved = date === "new" ? null : date;
  const [name, setName] = useState(saved?.name ?? starter?.name ?? "");
  const [dueOn, setDueOn] = useState(saved?.dueOn ?? "");
  const [repeats, setRepeats] = useState(saved?.repeats ?? starter?.repeats ?? "never");
  // Not always shown, so it follows what is saved until it is typed, and again once that changes.
  const savedDone = saved?.doneOn ?? "";
  const [typedDone, setTypedDone] = useState<{ over: string; text: string } | null>(null);
  const doneText = typedDone?.over === savedDone ? typedDone.text : savedDone;
  const [notes, setNotes] = useState(saved?.notes ?? "");
  const { formRef, check, shown } = useFormCheck();

  const doneOn = keptDoneOn(saved, repeats, doneText || null);
  // Only a one-off that was done says so here, so that it can be put back.
  const asksDone = saved?.doneOn && saved.repeats === "never" && repeats === "never";
  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const dueLine = isFullDate(dueOn) ? undefined : COPY.dueOnMissing;
  const doneLine = doneOn === null || isFullDate(doneOn) ? undefined : BUSINESS_COST_FORM.dateWrong;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (state.saving || nameLine || dueLine || doneLine) {
      return;
    }
    onSave({ name: name.trim(), dueOn, repeats, doneOn, notes: notes.trim() || null });
  };

  return (
    <form noValidate ref={formRef} className={costForm()} onSubmit={submit}>
      <FormField required error={shown(nameLine)} id="business-date-name" label={COPY.name}>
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
        <FormField required error={shown(dueLine)} id="business-date-due" label={COPY.dueOn}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={dueOn}
              onChange={(e) => setDueOn(e.target.value)}
            />
          )}
        </FormField>
        <FormField id="business-date-repeats" label={COPY.repeats}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={REPEATS.map((value) => ({ value, label: BUSINESS_REPEATS[value] }))}
              value={repeats}
              onChange={(e) => setRepeats(REPEATS.find((r) => r === e.target.value) ?? repeats)}
            />
          )}
        </FormField>
      </div>
      {asksDone ? (
        <FormField
          error={shown(doneLine)}
          hint={COPY.doneOnHint}
          id="business-date-done"
          label={COPY.doneOn}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={doneText}
              onChange={(e) => setTypedDone({ over: savedDone, text: e.target.value })}
            />
          )}
        </FormField>
      ) : null}
      <FormField id="business-date-notes" label={BUSINESS_COST_FORM.notes}>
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
        <Button id="business-date-save" pending={state.saving} type="submit">
          {BUSINESS_COST_FORM.save}
        </Button>
      </FormActions>
    </form>
  );
};
