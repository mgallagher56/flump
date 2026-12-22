import type { SplitPersonDto } from "@flump/api-contract";
import { SPLIT_NAME_MAX } from "@flump/api-contract";
import { SPLIT_PERSON_FORM as COPY } from "@flump/copy/splitCosts";
import {
  Button,
  Checkbox,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  TextInput,
} from "@repo/ui";
import { useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { personForm } from "./PersonDialog.styles";

export interface PersonDialogProps {
  /** The person to edit, "new" to add one, or null while closed. */
  person: SplitPersonDto | "new" | null;
  /** A new key starts the form again, with the latest of a person changed elsewhere. */
  formKey: string;
  /** The reader's own row: they leave with "Leave group", not from here. */
  isYou: boolean;
  /** Not in any cost or payment, so they can be taken out again. */
  canRemove: boolean;
  state: SaveState;
  onCancel: () => void;
  onAdd: (person: { id: string; name: string }) => void;
  onSave: (change: { name: string; hasLeft?: boolean }) => void;
  onRemove: () => void;
}

export const PersonDialog: FC<PersonDialogProps> = ({ person, formKey, onCancel, ...form }) => {
  const nameRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      id="split-person"
      initialFocus={() => nameRef.current}
      open={person !== null}
      size="sm"
      title={person === "new" ? COPY.addTitle : COPY.editTitle}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
    >
      {person ? (
        <PersonForm {...form} key={formKey} nameRef={nameRef} person={person} onCancel={onCancel} />
      ) : null}
    </Dialog>
  );
};

const PersonForm: FC<
  Omit<PersonDialogProps, "person" | "formKey"> & {
    person: SplitPersonDto | "new";
    nameRef: React.RefObject<HTMLInputElement | null>;
  }
> = ({ person, isYou, canRemove, state, nameRef, onCancel, onAdd, onSave, onRemove }) => {
  const saved = person === "new" ? null : person;
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(saved?.name ?? "");
  const [hasLeft, setHasLeft] = useState(saved?.hasLeft ?? false);
  const { formRef, check, shown } = useFormCheck();
  const missing = name.trim() === "";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (missing) {
      return;
    }
    if (saved) {
      onSave({ name: name.trim(), hasLeft: isYou ? undefined : hasLeft });
    } else {
      onAdd({ id, name: name.trim() });
    }
  };

  return (
    <form noValidate ref={formRef} className={personForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(missing ? COPY.nameMissing : undefined)}
        hint={COPY.nameHint}
        id="split-person-name"
        label={COPY.name}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            ref={nameRef}
            autoComplete="off"
            maxLength={SPLIT_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>
      {saved && !isYou ? (
        <Checkbox
          checked={hasLeft}
          hint={COPY.hasLeftHint}
          id="split-person-left"
          label={COPY.hasLeft}
          onChange={(e) => setHasLeft(e.target.checked)}
        />
      ) : null}
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          saved && canRemove ? (
            <Button type="button" variant="dangerSubtle" onClick={onRemove}>
              {COPY.remove}
            </Button>
          ) : undefined
        }
      >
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
