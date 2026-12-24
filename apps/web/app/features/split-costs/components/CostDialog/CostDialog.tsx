import type {
  AddSplitCostRequest,
  SplitCostDto,
  SplitGroupResponse,
  SplitPersonDto,
} from "@flump/api-contract";
import { SPLIT_WHAT_MAX } from "@flump/api-contract";
import {
  moneyIn,
  partLabel,
  percentageLabel,
  SPLIT_COST_FORM as COPY,
  splitPersonName as nameOf,
  splitProblemLine,
} from "@flump/copy/splitCosts";
import { percentageSplit, splitCost, typePercentage } from "@flump/finance-engine/split-costs";
import type { SplitMethod, SplitPersonInput } from "@flump/finance-engine/split-costs";
import { currencySymbol } from "@flump/format";
import {
  Button,
  Checkbox,
  controlProps,
  CurrencyInput,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  SegmentedControl,
  Select,
  TextInput,
  WholeNumberInput,
} from "@repo/ui";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { FC, FormEvent, RefObject } from "react";
import { PriceFields } from "~/components/dialogs/PriceFields/PriceFields";
import { fieldPair } from "~/components/dialogs/PriceFields/PriceFields.styles";
import { usePrice } from "~/components/dialogs/PriceFields/usePrice";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { dateProblem } from "../../splitCosts";
import {
  costForm,
  partFigure,
  peopleGroup,
  peopleLegend,
  personInput,
  personName,
  personLine,
  quietLine,
} from "./CostDialog.styles";

export interface CostDialogProps {
  /** The cost to edit, "new" to add one, or null while closed. */
  cost: SplitCostDto | "new" | null;
  /** A new key starts the form again: the next cost, or the latest of one changed elsewhere. */
  formKey: string;
  group: SplitGroupResponse;
  today: string;
  state: SaveState;
  /** The id a new cost goes under, given one with an id of its own. */
  idFor: (cost: AddSplitCostRequest) => string;
  onCancel: () => void;
  /** `another` keeps the form open for the next cost. */
  onSave: (cost: AddSplitCostRequest, another: boolean) => void;
  onDelete: () => void;
}

/**
 * Adds or changes a cost. It opens on the amount, paid by the reader and split equally between
 * everyone, so most costs need an amount, a name and Save. Each person's part is worked out by the
 * finance engine from the cost's own id, as the server does, so what shows here is what is saved.
 */
export const CostDialog: FC<CostDialogProps> = ({ cost, formKey, onCancel, ...form }) => {
  const amountRef = useRef<HTMLInputElement>(null);
  const isOpen = cost !== null;
  const shownForm = useRef<string | null>(null);
  // The dialog puts the focus on the amount when it opens, and remembers where it was. The form after
  // "Save and add another" is a new one in the same dialog, so it takes the focus here, before the
  // dialog finds the old form's button gone and takes the focus itself.
  useLayoutEffect(() => {
    if (isOpen && shownForm.current !== null) {
      amountRef.current?.focus();
    }
    shownForm.current = isOpen ? formKey : null;
  }, [isOpen, formKey]);
  return (
    <Dialog
      id="split-cost"
      initialFocus={() => amountRef.current}
      open={isOpen}
      title={cost === "new" ? COPY.addTitle : COPY.editTitle}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
    >
      {cost ? (
        <CostForm {...form} key={formKey} amountRef={amountRef} cost={cost} onCancel={onCancel} />
      ) : null}
    </Dialog>
  );
};

/** What each person has been given in the form. Kept while they are left out, so it comes back. */
interface PersonDraft {
  included: boolean;
  amount: number | null;
}

const draftOf = (cost: SplitCostDto | null, person: SplitPersonDto): PersonDraft => {
  const part = cost?.parts.find((p) => p.personId === person.id);
  return {
    included: cost ? part !== undefined : !person.hasLeft,
    amount: cost?.method === "exact" ? (part?.amount ?? null) : null,
  };
};

const CostForm: FC<
  Omit<CostDialogProps, "cost" | "formKey"> & {
    cost: SplitCostDto | "new";
    amountRef: RefObject<HTMLInputElement | null>;
  }
> = ({ cost, group, today, state, amountRef, idFor, onCancel, onSave, onDelete }) => {
  const [saved] = useState(cost === "new" ? null : cost);
  const [newId] = useState(() => crypto.randomUUID());
  const [what, setWhat] = useState(saved?.what ?? "");
  const [paidBy, setPaidBy] = useState(saved?.paidBy ?? group.you);
  const [date, setDate] = useState(saved?.date ?? today);
  const dateLine = dateProblem(date);
  const price = usePrice({
    ownCurrency: group.currency,
    saved,
    rates: { day: dateLine ? null : date, today, costs: group.costs },
  });
  const { amount } = price;
  const [method, setMethod] = useState<SplitMethod>(saved?.method ?? "equal");
  const [drafts, setDrafts] = useState(
    () => new Map(group.people.map((p) => [p.id, draftOf(saved, p)])),
  );
  const [percentages, setPercentages] = useState<ReadonlyMap<string, number | null>>(new Map());
  const { formRef, check, shown } = useFormCheck();

  const money = moneyIn(group.currency);
  // Saving while the rate is on its way waits for it, unless something changes in between.
  const fields = JSON.stringify([
    price.typed,
    what,
    paidBy,
    date,
    method,
    [...drafts],
    [...percentages],
  ]);
  const [queued, setQueued] = useState<{ fields: string; another: boolean; isDue: boolean } | null>(
    null,
  );
  if (queued && queued.fields !== fields) {
    setQueued(null);
  }

  // Someone who has left stays on a cost they were in, and is not offered on any other.
  const people = group.people.filter(
    (p) => !p.hasLeft || saved?.parts.some((part) => part.personId === p.id),
  );
  const payers = group.people.filter((p) => !p.hasLeft || p.id === saved?.paidBy);
  // Someone can join the group while the form is open.
  const draftFor = (person: SplitPersonDto) => drafts.get(person.id) ?? draftOf(saved, person);
  const included = people.filter((p) => draftFor(p).included);
  const includedIds = included.map((p) => p.id);
  const byPercentage = percentageSplit(includedIds, percentages, saved);
  const percentageOf = new Map(byPercentage.people.map((p) => [p.personId, p.percentage]));
  const splitPeople: Array<SplitPersonInput> =
    method === "shares"
      ? byPercentage.people.map(({ personId, shares }) => ({ personId, shares }))
      : included.map((p) => ({
          personId: p.id,
          amount: method === "exact" ? draftFor(p).amount : null,
        }));
  /** The cost as it stands, whether or not it can be saved yet. */
  const typed: AddSplitCostRequest = {
    id: newId,
    what: what.trim(),
    amount: amount ?? 0,
    paidBy,
    date,
    method,
    people: splitPeople.map((p) => ({
      personId: p.personId,
      shares: p.shares ?? undefined,
      amount: p.amount ?? undefined,
    })),
    original: price.original,
  };
  const id = saved?.id ?? idFor(typed);
  const split =
    method === "shares" && byPercentage.problem
      ? { ok: false as const, problem: byPercentage.problem }
      : splitCost({ costId: id, amount: amount ?? Number.NaN, method, people: splitPeople });
  const partOf = new Map(split.ok ? split.parts.map((p) => [p.personId, p.amount]) : []);

  const whatLine = what.trim() ? undefined : COPY.whatMissing;
  const splitLine =
    price.ready && split.ok === false && split.problem.code !== "amount"
      ? splitProblemLine(split.problem, money)
      : undefined;

  const setPerson = (person: SplitPersonDto, change: Partial<PersonDraft>) =>
    setDrafts((now) =>
      new Map(now).set(person.id, {
        ...(now.get(person.id) ?? draftOf(saved, person)),
        ...change,
      }),
    );

  /** The cost as typed, or null while something is missing. */
  const typedCost = (): AddSplitCostRequest | null =>
    amount === null || !split.ok || !price.ready || whatLine || dateLine ? null : { ...typed, id };

  const send = (another: boolean) => {
    if (price.isLooking && !price.lines.asked && !whatLine) {
      price.leaveRateBox();
      setQueued({ fields, another, isDue: false });
      return;
    }
    check();
    const ready = typedCost();
    if (ready && !state.saving) {
      onSave(ready, another);
    }
  };

  // The rate a held save was waiting for has come, or cannot be had, and no other save is on its way.
  if (queued && !queued.isDue && !price.isLooking && !state.saving) {
    setQueued({ ...queued, isDue: true });
    // Whatever turns out to be missing is said.
    check();
  }
  const due = queued?.isDue ? queued : null;
  const sendDue = useEffectEvent((another: boolean) => {
    const ready = typedCost();
    if (ready) {
      onSave(ready, another);
    }
  });
  useEffect(() => {
    if (due) {
      sendDue(due.another);
    }
  }, [due]);

  const personControl = (person: SplitPersonDto, draft: PersonDraft) => {
    if (!draft.included) {
      return null;
    }
    if (method === "exact") {
      return (
        <span className={personInput({ kind: "exact" })}>
          <CurrencyInput
            aria-label={partLabel(nameOf(person))}
            min={0}
            prefix={currencySymbol(group.currency)}
            size="sm"
            value={draft.amount}
            onValueChange={(value) => setPerson(person, { amount: value })}
          />
        </span>
      );
    }
    const part = partOf.get(person.id);
    const figure = part === undefined ? null : <span className={partFigure()}>{money(part)}</span>;
    return method === "shares" ? (
      <>
        {figure}
        <span className={personInput({ kind: "percentage" })}>
          <WholeNumberInput
            aria-label={percentageLabel(nameOf(person))}
            min={1}
            size="sm"
            suffix="%"
            value={percentageOf.get(person.id)}
            onValueChange={(value) =>
              setPercentages((now) => typePercentage(now, includedIds, person.id, value))
            }
          />
        </span>
      </>
    ) : (
      figure
    );
  };

  return (
    <form
      noValidate
      ref={formRef}
      className={costForm()}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        send(false);
      }}
    >
      <PriceFields
        amountRef={amountRef}
        chargedHint={COPY.chargedHint}
        idPrefix="split-cost"
        price={price}
        shown={shown}
      />
      <FormField
        required
        error={shown(whatLine)}
        hint={COPY.whatHint}
        id="split-cost-what"
        label={COPY.what}
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="off"
            maxLength={SPLIT_WHAT_MAX}
            value={what}
            onChange={(e) => setWhat(e.target.value)}
          />
        )}
      </FormField>
      <div className={fieldPair()}>
        <FormField id="split-cost-paid-by" label={COPY.paidBy}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={payers.map((p) => ({ value: p.id, label: nameOf(p) }))}
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
            />
          )}
        </FormField>
        <FormField required error={shown(dateLine)} id="split-cost-date" label={COPY.date}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          )}
        </FormField>
      </div>
      <SegmentedControl
        legend={COPY.method}
        options={[
          { value: "equal", label: COPY.equal },
          { value: "shares", label: COPY.percentages },
          { value: "exact", label: COPY.exact },
        ]}
        value={method}
        onValueChange={setMethod}
      />
      {method === "shares" ? <p className={quietLine()}>{COPY.percentagesHint}</p> : null}
      <fieldset aria-describedby="split-cost-split" className={peopleGroup()}>
        <legend className={peopleLegend()}>{COPY.people}</legend>
        {people.map((person) => {
          const draft = draftFor(person);
          return (
            <div className={personLine()} key={person.id}>
              <div className={personName()}>
                <Checkbox
                  checked={draft.included}
                  label={nameOf(person)}
                  onChange={(e) => setPerson(person, { included: e.target.checked })}
                />
              </div>
              {personControl(person, draft)}
            </div>
          );
        })}
        <p aria-live="polite" className={quietLine()} id="split-cost-split">
          {splitLine}
        </p>
      </fieldset>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          saved ? (
            <Button type="button" variant="dangerSubtle" onClick={onDelete}>
              {COPY.delete}
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={() => send(true)}>
              {COPY.saveAndAdd}
            </Button>
          )
        }
      >
        <Button type="button" variant="ghost" onClick={onCancel}>
          {COPY.cancel}
        </Button>
        <Button
          data-testid="split-cost-save"
          id="split-cost-save"
          pending={state.saving || (queued !== null && !queued.isDue)}
          type="submit"
        >
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
