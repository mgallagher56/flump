import { PLAN_A_CHANGE, PLAN_FORM, PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import { MAX_PLAN_NAME_LENGTH } from "@flump/finance-engine/plan-change";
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
import { nameForm } from "./PlanNameDialog.styles";

export interface PlanNameDialogProps {
  title: string;
  name: string;
  saving: boolean;
  error?: string | null;
  onName?: (name: string) => void;
  onSave: (name: string) => void;
  onCancel: () => void;
}

export const PlanNameDialog: FC<PlanNameDialogProps> = ({
  title,
  name,
  saving,
  error = null,
  onName,
  onSave,
  onCancel,
}) => {
  const [typed, setTyped] = useState(name);
  const { formRef, check, shown } = useFormCheck();
  const trimmed = typed.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    check();
    if (trimmed && !saving) {
      onSave(trimmed);
    }
  };
  return (
    <Dialog
      open
      id="plan-name"
      initialFocus={() => document.getElementById("plan-name-field")}
      size="sm"
      title={title}
      onOpenChange={(open) => {
        if (!open && !saving) {
          onCancel();
        }
      }}
    >
      <form noValidate className={nameForm()} ref={formRef} onSubmit={submit}>
        <FormField
          required
          error={shown(trimmed ? undefined : PLAN_FORM_PROBLEM.name)}
          id="plan-name-field"
          label={PLAN_A_CHANGE.name}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              maxLength={MAX_PLAN_NAME_LENGTH}
              value={typed}
              onChange={(event) => {
                setTyped(event.target.value);
                onName?.(event.target.value);
              }}
            />
          )}
        </FormField>
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
        <FormActions>
          <Button disabled={saving} type="button" variant="ghost" onClick={onCancel}>
            {PLAN_FORM.cancel}
          </Button>
          <Button pending={saving} type="submit">
            {title}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
