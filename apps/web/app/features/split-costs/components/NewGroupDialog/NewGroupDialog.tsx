import type { CreateSplitGroupRequest } from "@flump/api-contract";
import { SPLIT_COSTS_LIMITS, SPLIT_NAME_MAX } from "@flump/api-contract";
import {
  personFieldLabel,
  removePersonLabel,
  SPLIT_GROUP_FORM as COPY,
  splitCurrencyOptions,
} from "@flump/copy/splitCosts";
import { Plus, Trash2 } from "@flump/icons/web";
import {
  Button,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  Icon,
  IconButton,
  InlineAlert,
  Select,
  TextInput,
} from "@repo/ui";
import { useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import {
  newGroupForm,
  peopleFields,
  peopleHint,
  peopleLegend,
  personRow,
} from "./NewGroupDialog.styles";

export interface NewGroupDialogProps {
  open: boolean;
  /** The person's own currency: what the group starts in. */
  currency: string;
  /** The first name on their profile, if any. */
  yourName: string;
  state: SaveState;
  onCancel: () => void;
  onCreate: (group: CreateSplitGroupRequest) => void;
}

/** A name and who is in it. Nothing else has to be decided before the first cost. */
export const NewGroupDialog: FC<NewGroupDialogProps> = ({ open, onCancel, ...form }) => {
  const nameRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      id="split-new-group"
      initialFocus={() => nameRef.current}
      open={open}
      title={COPY.title}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
    >
      {open ? <NewGroupForm {...form} nameRef={nameRef} onCancel={onCancel} /> : null}
    </Dialog>
  );
};

const NewGroupForm: FC<
  Omit<NewGroupDialogProps, "open"> & { nameRef: React.RefObject<HTMLInputElement | null> }
> = ({ currency: ownCurrency, yourName, state, nameRef, onCancel, onCreate }) => {
  // Made once, so pressing Create again after a lost answer never makes a second group.
  const [ids] = useState(() => ({ group: crypto.randomUUID(), me: crypto.randomUUID() }));
  const [name, setName] = useState("");
  const [me, setMe] = useState(yourName);
  const [people, setPeople] = useState(() =>
    [0, 1].map(() => ({ id: crypto.randomUUID() as string, name: "" })),
  );
  const [currency, setCurrency] = useState(ownCurrency);
  const { formRef, check, shown } = useFormCheck();

  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const meLine = me.trim() ? undefined : COPY.yourNameMissing;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (state.saving || nameLine || meLine) {
      return;
    }
    onCreate({
      id: ids.group,
      name: name.trim(),
      currency,
      me: { id: ids.me, name: me.trim() },
      people: people.flatMap((p) => (p.name.trim() ? [{ id: p.id, name: p.name.trim() }] : [])),
    });
  };

  return (
    <form noValidate ref={formRef} className={newGroupForm()} onSubmit={submit}>
      <FormField
        required
        error={shown(nameLine)}
        hint={COPY.nameHint}
        id="split-group-name"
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
      <FormField
        required
        error={shown(meLine)}
        hint={COPY.yourNameHint}
        id="split-your-name"
        label={COPY.yourName}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="off"
            maxLength={SPLIT_NAME_MAX}
            value={me}
            onChange={(e) => setMe(e.target.value)}
          />
        )}
      </FormField>
      <fieldset aria-describedby="split-people-hint" className={peopleFields()}>
        <legend className={peopleLegend()}>{COPY.people}</legend>
        <p className={peopleHint()} id="split-people-hint">
          {COPY.peopleHint}
        </p>
        {people.map((person, i) => (
          <div className={personRow()} key={person.id}>
            <TextInput
              aria-label={personFieldLabel(i + 2)}
              autoComplete="off"
              maxLength={SPLIT_NAME_MAX}
              placeholder={COPY.personName}
              value={person.name}
              onChange={(e) =>
                setPeople(
                  people.map((p) => (p.id === person.id ? { ...p, name: e.target.value } : p)),
                )
              }
            />
            <IconButton
              label={removePersonLabel(i + 2)}
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => setPeople(people.filter((p) => p.id !== person.id))}
            >
              <Icon icon={Trash2} size="sm" />
            </IconButton>
          </div>
        ))}
        {people.length < SPLIT_COSTS_LIMITS.people - 1 ? (
          <div>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => setPeople([...people, { id: crypto.randomUUID(), name: "" }])}
            >
              <Icon icon={Plus} size="sm" />
              {COPY.addPerson}
            </Button>
          </div>
        ) : null}
      </fieldset>
      <FormField hint={COPY.currencyHint} id="split-group-currency" label={COPY.currency}>
        {(field) => (
          <Select
            {...controlProps(field)}
            options={splitCurrencyOptions(ownCurrency)}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          />
        )}
      </FormField>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {COPY.cancel}
        </Button>
        <Button
          data-testid="split-create-group"
          id="split-create-group"
          pending={state.saving}
          type="submit"
        >
          {COPY.create}
        </Button>
      </FormActions>
    </form>
  );
};
