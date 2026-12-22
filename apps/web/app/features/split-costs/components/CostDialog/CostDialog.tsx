import type {
  AddSplitCostRequest,
  SplitCostDto,
  SplitGroupResponse,
  SplitPersonDto,
} from "@flump/api-contract";
import { SPLIT_WHAT_MAX } from "@flump/api-contract";
import {
  amountProblem,
  convertedLine,
  moneyIn,
  partLabel,
  rateLabel,
  sharesLabel,
  SPLIT_COST_FORM as COPY,
  splitCurrencyOptions,
  splitPersonName as nameOf,
  splitProblemLine,
} from "@flump/copy/splitCosts";
import { convertCost, lastRate, MAX_SHARES, splitCost } from "@flump/finance-engine/split-costs";
import type { SplitMethod } from "@flump/finance-engine/split-costs";
import { currencySymbol } from "@flump/format";
import {
  Button,
  Checkbox,
  controlProps,
  CurrencyInput,
  DecimalInput,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  SegmentedControl,
  Select,
  TextInput,
  WholeNumberInput,
} from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC, FormEvent, RefObject } from "react";
import { dateProblem } from "../../splitCosts";
import type { SaveState } from "../../splitCosts";
import { useFormCheck } from "../../useFormCheck";
import {
  costForm,
  fieldPair,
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
  return (
    <Dialog
      id="split-cost"
      initialFocus={() => amountRef.current}
      open={cost !== null}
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
  shares: number | null;
  amount: number | null;
}

const draftOf = (cost: SplitCostDto | null, person: SplitPersonDto): PersonDraft => {
  const part = cost?.parts.find((p) => p.personId === person.id);
  return {
    included: cost ? part !== undefined : !person.hasLeft,
    shares: part?.shares ?? 1,
    amount: cost?.method === "exact" ? (part?.amount ?? null) : null,
  };
};

const CostForm: FC<
  Omit<CostDialogProps, "cost" | "formKey"> & {
    cost: SplitCostDto | "new";
    amountRef: RefObject<HTMLInputElement | null>;
  }
> = ({ cost, group, today, state, amountRef, onCancel, onSave, onDelete }) => {
  const saved = cost === "new" ? null : cost;
  const [id] = useState(() => saved?.id ?? crypto.randomUUID());
  const [currency, setCurrency] = useState(saved?.original?.currency ?? group.currency);
  // The amount as paid: in `currency`, which is the group's own unless another was chosen.
  const [paid, setPaid] = useState<number | null>(saved?.original?.amount ?? saved?.amount ?? null);
  const [byRate, setByRate] = useState(saved?.original ? saved.original.rate !== null : true);
  const [rate, setRate] = useState<number | null>(saved?.original?.rate ?? null);
  const [charged, setCharged] = useState<number | null>(saved?.original ? saved.amount : null);
  const [what, setWhat] = useState(saved?.what ?? "");
  const [paidBy, setPaidBy] = useState(saved?.paidBy ?? group.you);
  const [date, setDate] = useState(saved?.date ?? today);
  const [method, setMethod] = useState<SplitMethod>(saved?.method ?? "equal");
  const [drafts, setDrafts] = useState(
    () => new Map(group.people.map((p) => [p.id, draftOf(saved, p)])),
  );
  const { formRef, check, shown } = useFormCheck();
  // The dialog does this when it opens; the form after "Save and add another" is a new one.
  useEffect(() => amountRef.current?.focus(), [amountRef]);

  const money = moneyIn(group.currency);
  const abroad = currency !== group.currency;
  const converted = paid !== null && rate !== null ? convertCost(paid, rate) : null;
  const ownAmount = byRate ? converted : charged;
  const amount = abroad ? ownAmount : paid;

  // Someone who has left stays on a cost they were in, and is not offered on any other.
  const people = group.people.filter(
    (p) => !p.hasLeft || saved?.parts.some((part) => part.personId === p.id),
  );
  const payers = group.people.filter((p) => !p.hasLeft || p.id === saved?.paidBy);
  // Someone can join the group while the form is open.
  const draftFor = (person: SplitPersonDto) => drafts.get(person.id) ?? draftOf(saved, person);
  const included = people.flatMap((p) => {
    const { included: isIn, shares, amount: exact } = draftFor(p);
    return isIn ? [{ personId: p.id, shares, amount: exact }] : [];
  });
  const split = splitCost({ costId: id, amount: amount ?? Number.NaN, method, people: included });
  const partOf = new Map(split.ok ? split.parts.map((p) => [p.personId, p.amount]) : []);

  const paidLine = amountProblem(paid);
  // The rate is only wrong once there is an amount for it to turn into.
  const rateLine =
    abroad && byRate && !paidLine && converted === null ? COPY.rateMissing : undefined;
  const chargedLine = abroad && !byRate ? amountProblem(charged) : undefined;
  const whatLine = what.trim() ? undefined : COPY.whatMissing;
  const dateLine = dateProblem(date);
  const amountReady = !paidLine && !rateLine && !chargedLine;
  const splitLine =
    amountReady && split.ok === false && split.problem.code !== "amount"
      ? splitProblemLine(split.problem, money)
      : undefined;

  const setPerson = (person: SplitPersonDto, change: Partial<PersonDraft>) =>
    setDrafts((now) =>
      new Map(now).set(person.id, {
        ...(now.get(person.id) ?? draftOf(saved, person)),
        ...change,
      }),
    );

  const send = (another: boolean) => {
    check();
    if (state.saving || paid === null || amount === null || !split.ok) {
      return;
    }
    if (!amountReady || whatLine || dateLine) {
      return;
    }
    onSave(
      {
        id,
        what: what.trim(),
        amount,
        paidBy,
        date,
        method,
        people: included.map((p) => ({
          personId: p.personId,
          shares: method === "shares" ? (p.shares ?? undefined) : undefined,
          amount: method === "exact" ? (p.amount ?? undefined) : undefined,
        })),
        original: abroad ? { amount: paid, currency, rate: byRate ? rate : null } : null,
      },
      another,
    );
  };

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
        <span className={personInput({ kind: "shares" })}>
          <WholeNumberInput
            aria-label={sharesLabel(nameOf(person))}
            max={MAX_SHARES}
            min={1}
            size="sm"
            value={draft.shares}
            onValueChange={(value) => setPerson(person, { shares: value })}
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
      <div className={fieldPair()}>
        <FormField required error={shown(paidLine)} id="split-cost-amount" label={COPY.amount}>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              ref={amountRef}
              prefix={currencySymbol(currency)}
              value={paid}
              onValueChange={setPaid}
            />
          )}
        </FormField>
        <FormField id="split-cost-currency" label={COPY.currency}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={splitCurrencyOptions(currency)}
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setRate(lastRate(group.costs, e.target.value));
              }}
            />
          )}
        </FormField>
      </div>
      {abroad ? (
        <>
          <SegmentedControl
            legend={COPY.rateChoice}
            options={[
              { value: "rate", label: COPY.byRate },
              { value: "charged", label: COPY.byCharged },
            ]}
            value={byRate ? "rate" : "charged"}
            onValueChange={(value) => setByRate(value === "rate")}
          />
          {byRate ? (
            <FormField
              required
              error={shown(rateLine)}
              hint={converted === null ? undefined : convertedLine(money(converted))}
              id="split-cost-rate"
              label={rateLabel(currency, group.currency)}
            >
              {(field) => (
                <DecimalInput
                  {...controlProps(field)}
                  decimals={6}
                  value={rate}
                  onValueChange={setRate}
                />
              )}
            </FormField>
          ) : (
            <FormField
              required
              error={shown(chargedLine)}
              hint={COPY.chargedHint}
              id="split-cost-charged"
              label={COPY.charged}
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  prefix={currencySymbol(group.currency)}
                  value={charged}
                  onValueChange={setCharged}
                />
              )}
            </FormField>
          )}
        </>
      ) : null}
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
          { value: "shares", label: COPY.shares },
          { value: "exact", label: COPY.exact },
        ]}
        value={method}
        onValueChange={setMethod}
      />
      {method === "shares" ? <p className={quietLine()}>{COPY.sharesHint}</p> : null}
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
          pending={state.saving}
          type="submit"
        >
          {COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
