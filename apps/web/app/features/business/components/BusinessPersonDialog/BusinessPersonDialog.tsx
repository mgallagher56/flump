import { BusinessPersonRole } from "@flump/api-contract";
import type { BusinessPersonDto, SaveBusinessPersonRequest } from "@flump/api-contract";
import {
  BUSINESS_PEOPLE,
  BUSINESS_PERSON_FORM as COPY,
  BUSINESS_ROLE,
  BUSINESS_ROLE_HINT,
} from "@flump/copy/businessPeople";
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
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { personForm } from "./BusinessPersonDialog.styles";

export interface BusinessPersonDialogProps {
  open: boolean;
  person: BusinessPersonDto | "new";
  /** A new key starts the form again. */
  formKey: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (person: SaveBusinessPersonRequest) => void;
  onDelete: () => void;
}

export const BusinessPersonDialog: FC<BusinessPersonDialogProps> = ({
  open,
  person,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-person"
    open={open}
    size="sm"
    title={person === "new" ? BUSINESS_PEOPLE.addTitle : BUSINESS_PEOPLE.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <PersonForm {...form} key={formKey} person={person} onCancel={onCancel} />
  </Dialog>
);

const PersonForm: FC<Omit<BusinessPersonDialogProps, "open" | "formKey">> = ({
  person,
  state,
  onCancel,
  onSave,
  onDelete,
}) => {
  const saved = person === "new" ? null : person;
  const [name, setName] = useState(saved?.name ?? "");
  const [role, setRole] = useState<BusinessPersonRole>(saved?.role ?? "director");
  const { formRef, check, shown } = useFormCheck();
  const typed = name.trim();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (typed && !state.saving) {
      onSave({ name: typed, role });
    }
  };

  return (
    <form noValidate ref={formRef} className={personForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(typed ? undefined : COPY.nameMissing)}
        hint={COPY.nameHint}
        id="business-person-name"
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
      <FormField hint={BUSINESS_ROLE_HINT[role]} id="business-person-role" label={COPY.role}>
        {(field) => (
          <Select
            {...controlProps(field)}
            options={BusinessPersonRole.options.map((value) => ({
              value,
              label: BUSINESS_ROLE[value],
            }))}
            value={role}
            onChange={(e) => setRole(BusinessPersonRole.parse(e.target.value))}
          />
        )}
      </FormField>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          saved && !saved.left ? (
            <Button disabled={state.saving} type="button" variant="dangerSubtle" onClick={onDelete}>
              {COPY.remove}
            </Button>
          ) : undefined
        }
      >
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {COPY.cancel}
        </Button>
        <Button id="business-person-save" pending={state.saving} type="submit">
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
