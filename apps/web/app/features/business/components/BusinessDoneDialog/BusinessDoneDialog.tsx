import type { BusinessDateDto, SaveBusinessDateRequest } from "@flump/api-contract";
import { BUSINESS_COST_FORM } from "@flump/copy/business";
import { BUSINESS_DONE_FORM as COPY, businessNextTooSoon } from "@flump/copy/businessMoney";
import { suggestedNextBusinessDate } from "@flump/finance-engine/business-money";
import {
  Button,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  formatDate,
  InlineAlert,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { isFullDate } from "../../business";
import { costForm } from "../BusinessCostDialog/BusinessCostDialog.styles";

export interface BusinessDoneDialogProps {
  open: boolean;
  /** The deadline that was met, as it is saved now: it can change while this is open. */
  date: BusinessDateDto;
  /** A new key starts the form again. */
  formKey: string;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (date: SaveBusinessDateRequest) => void;
}

/** Marks a deadline as done. One that repeats asks for its next date, with one to start from. */
export const BusinessDoneDialog: FC<BusinessDoneDialogProps> = ({
  open,
  date,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    description={date.name}
    id="business-done"
    open={open}
    size="sm"
    title={COPY.title}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <DoneForm {...form} date={date} key={formKey} onCancel={onCancel} />
  </Dialog>
);

const doneWrong = (doneOn: string, today: string): string | undefined => {
  if (!isFullDate(doneOn)) {
    return COPY.doneOnMissing;
  }
  return doneOn > today ? COPY.doneOnAhead : undefined;
};

const nextWrong = (next: string, dueOn: string): string | undefined => {
  if (!isFullDate(next)) {
    return COPY.nextMissing;
  }
  return next > dueOn ? undefined : businessNextTooSoon(formatDate(dueOn));
};

const DoneForm: FC<Omit<BusinessDoneDialogProps, "open" | "formKey">> = ({
  date,
  today,
  state,
  onCancel,
  onSave,
}) => {
  const { name, dueOn, repeats, notes } = date;
  const [doneOn, setDoneOn] = useState(today);
  const [typedNext, setTypedNext] = useState<string | null>(null);
  const suggested = suggestedNextBusinessDate(date);
  // Null when it does not repeat, so nothing is asked.
  const next = suggested === null ? null : (typedNext ?? suggested);
  const { formRef, check, shown } = useFormCheck();
  const doneLine = doneWrong(doneOn, today);
  const nextLine = next === null ? undefined : nextWrong(next, dueOn);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (!doneLine && !nextLine && !state.saving) {
      onSave({ name, dueOn: next ?? dueOn, repeats, doneOn, notes });
    }
  };

  return (
    <form noValidate ref={formRef} className={costForm()} onSubmit={submit}>
      <FormField required error={shown(doneLine)} id="business-done-on" label={COPY.doneOn}>
        {(field) => (
          <TextInput
            {...controlProps(field)}
            type="date"
            value={doneOn}
            onChange={(e) => setDoneOn(e.target.value)}
          />
        )}
      </FormField>
      {next === null ? null : (
        <FormField
          required
          error={shown(nextLine)}
          hint={COPY.nextHint}
          id="business-done-next"
          label={COPY.next}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={next}
              onChange={(e) => setTypedNext(e.target.value)}
            />
          )}
        </FormField>
      )}
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions>
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {BUSINESS_COST_FORM.cancel}
        </Button>
        <Button id="business-done-save" pending={state.saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
