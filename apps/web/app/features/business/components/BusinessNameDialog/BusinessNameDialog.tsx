import { BUSINESS_NAME_FORM as COPY } from "@flump/copy/business";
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
import { nameForm } from "./BusinessNameDialog.styles";

export interface BusinessNameDialogProps {
  open: boolean;
  /** A new key starts the form again. */
  formKey: string;
  /** Null before the business has one. */
  name: string | null;
  state: SaveState;
  onCancel: () => void;
  onSave: (name: string) => void;
}

/** Names the business, or renames it. */
export const BusinessNameDialog: FC<BusinessNameDialogProps> = ({
  open,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-name"
    open={open}
    size="sm"
    title={form.name === null ? COPY.addTitle : COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <BusinessNameForm {...form} key={formKey} onCancel={onCancel} />
  </Dialog>
);

const BusinessNameForm: FC<Omit<BusinessNameDialogProps, "open" | "formKey">> = ({
  name: savedName,
  state,
  onCancel,
  onSave,
}) => {
  const [name, setName] = useState(savedName ?? "");
  const { formRef, check, shown } = useFormCheck();
  const typed = name.trim();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (typed && !state.saving) {
      onSave(typed);
    }
  };

  return (
    <form noValidate ref={formRef} className={nameForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(typed ? undefined : COPY.nameMissing)}
        hint={COPY.nameHint}
        id="business-name-field"
        label={COPY.name}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="organization"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions>
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {COPY.cancel}
        </Button>
        <Button pending={state.saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
