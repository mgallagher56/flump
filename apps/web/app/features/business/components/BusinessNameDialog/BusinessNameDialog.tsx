import { BUSINESS_NAME_FORM as COPY } from "@flump/copy/business";
import { BUSINESS_OWN_NAME, BUSINESS_PERSON_FORM } from "@flump/copy/businessPeople";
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
  /** Whose name: the business's, or its owner's own in it. */
  of?: "business" | "owner";
  name: string | null;
  state: SaveState;
  onCancel: () => void;
  onSave: (name: string) => void;
}

const WORDS = {
  business: {
    label: COPY.name,
    hint: COPY.nameHint,
    missing: COPY.nameMissing,
    autoComplete: "organization",
  },
  owner: {
    label: BUSINESS_PERSON_FORM.name,
    hint: BUSINESS_OWN_NAME.hint,
    missing: BUSINESS_PERSON_FORM.nameMissing,
    autoComplete: "name",
  },
} as const;

/** Names the business, or its owner, or changes the name. */
export const BusinessNameDialog: FC<BusinessNameDialogProps> = ({
  open,
  formKey,
  onCancel,
  of = "business",
  ...form
}) => (
  <Dialog
    id={`${of}-name`}
    open={open}
    size="sm"
    title={
      of === "owner" ? BUSINESS_OWN_NAME.title : form.name === null ? COPY.addTitle : COPY.editTitle
    }
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <BusinessNameForm {...form} key={formKey} of={of} onCancel={onCancel} />
  </Dialog>
);

const BusinessNameForm: FC<Omit<BusinessNameDialogProps, "open" | "formKey">> = ({
  of = "business",
  name: savedName,
  state,
  onCancel,
  onSave,
}) => {
  const [name, setName] = useState(savedName ?? "");
  const { formRef, check, shown } = useFormCheck();
  const typed = name.trim();
  const words = WORDS[of];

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
        error={shown(typed ? undefined : words.missing)}
        hint={words.hint}
        id={`${of}-name-field`}
        label={words.label}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete={words.autoComplete}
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
