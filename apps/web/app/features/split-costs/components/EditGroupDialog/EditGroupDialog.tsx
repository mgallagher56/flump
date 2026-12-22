import { SPLIT_NAME_MAX } from "@flump/api-contract";
import { SPLIT_GROUP_FORM as COPY, splitCurrencyOptions } from "@flump/copy/splitCosts";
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
import { editGroupForm } from "./EditGroupDialog.styles";

export interface EditGroupDialogProps {
  open: boolean;
  /** A new key starts the form again, with the latest of a group changed elsewhere. */
  formKey: string;
  name: string;
  currency: string;
  /** False once there is a cost or a payment: their amounts are in the currency they were typed in. */
  canChangeCurrency: boolean;
  state: SaveState;
  onCancel: () => void;
  onSave: (change: { name: string; currency?: string }) => void;
}

export const EditGroupDialog: FC<EditGroupDialogProps> = ({ open, formKey, onCancel, ...form }) => (
  <Dialog
    id="split-edit-group"
    open={open}
    size="sm"
    title={COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    {open ? <EditGroupForm {...form} key={formKey} onCancel={onCancel} /> : null}
  </Dialog>
);

const EditGroupForm: FC<Omit<EditGroupDialogProps, "open" | "formKey">> = ({
  name: savedName,
  currency: savedCurrency,
  canChangeCurrency,
  state,
  onCancel,
  onSave,
}) => {
  const [name, setName] = useState(savedName);
  const [currency, setCurrency] = useState(savedCurrency);
  const { formRef, check, shown } = useFormCheck();
  const missing = name.trim() === "";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (!missing) {
      onSave({ name: name.trim(), currency: canChangeCurrency ? currency : undefined });
    }
  };

  return (
    <form noValidate ref={formRef} className={editGroupForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(missing ? COPY.nameMissing : undefined)}
        id="split-edit-name"
        label={COPY.name}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="off"
            maxLength={SPLIT_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>
      {canChangeCurrency ? (
        <FormField hint={COPY.currencyHint} id="split-edit-currency" label={COPY.currency}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={splitCurrencyOptions(savedCurrency)}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            />
          )}
        </FormField>
      ) : null}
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
