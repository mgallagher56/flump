import { BUSINESS_COST_FORM, BUSINESS_REPAY_FORM as COPY } from "@flump/copy/business";
import {
  Button,
  controlProps,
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
import { owedLine, repayForm } from "./BusinessRepayDialog.styles";

export interface BusinessRepayDialogProps {
  open: boolean;
  /** A new key starts the form again. */
  formKey: string;
  /** What is about to be marked: "£46.20 for 3 payments". */
  owed: string;
  today: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (repaidOn: string) => void;
}

/** Marks everything the business owes one person as paid back on one day. */
export const BusinessRepayDialog: FC<BusinessRepayDialogProps> = ({
  open,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    description={COPY.part}
    id="business-repay"
    open={open}
    size="sm"
    title={COPY.title}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <RepayForm {...form} key={formKey} onCancel={onCancel} />
  </Dialog>
);

const RepayForm: FC<Omit<BusinessRepayDialogProps, "open" | "formKey">> = ({
  owed,
  today,
  state,
  onCancel,
  onSave,
}) => {
  const [date, setDate] = useState(today);
  const { formRef, check, shown } = useFormCheck();
  const line = isFullDate(date) ? undefined : COPY.dateMissing;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (!line && !state.saving) {
      onSave(date);
    }
  };

  return (
    <form noValidate ref={formRef} className={repayForm()} onSubmit={submit}>
      <p className={owedLine()}>{owed}</p>
      <FormField required error={shown(line)} id="business-repay-date" label={COPY.date}>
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
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {BUSINESS_COST_FORM.cancel}
        </Button>
        <Button id="business-repay-save" pending={state.saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
