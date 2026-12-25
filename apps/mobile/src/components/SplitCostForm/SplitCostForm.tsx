import type {
  AddSplitCostRequest,
  SplitCostDto,
  SplitGroupResponse,
  SplitPersonDto,
} from "@flump/api-contract";
import { SPLIT_WHAT_MAX } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  moneyIn,
  partLabel,
  percentageLabel,
  SPLIT_COST_FORM as COPY,
  splitPersonName,
  splitProblemLine,
} from "@flump/copy/splitCosts";
import { percentageSplit, splitCost, typePercentage } from "@flump/finance-engine/split-costs";
import type { SplitMethod, SplitPersonInput } from "@flump/finance-engine/split-costs";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { View } from "react-native";
import type { TextStyle } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { CurrencyFields } from "../CurrencyFields/CurrencyFields";
import type { LoadDayRates } from "../CurrencyFields/useDayRates";
import { usePrice } from "../CurrencyFields/usePrice";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { TickBox } from "../TickBox/TickBox";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./SplitCostForm.styles";

export interface SplitCostFormProps {
  /** The cost to change, or null for a new one. */
  cost: SplitCostDto | null;
  /** A new cost's id, made once by the parent: it decides who takes the odd penny. */
  newId: string;
  /** The id a new cost goes under, given one with `newId`. */
  idFor?: (cost: AddSplitCostRequest) => string;
  group: SplitGroupResponse;
  /** Today in London, "YYYY-MM-DD": a new cost's date. */
  todayIso: string;
  /** Looks up a day's exchange rates. Left out with no connection: the last rate is used. */
  loadRates?: LoadDayRates;
  /** No connection. The form stays, and saves once Flump answers, unless the cost is `kept`. */
  offline?: boolean;
  /** Offline, Save keeps this cost on the phone, to send later. */
  kept?: boolean;
  saving?: boolean;
  error?: string | null;
  /** `another` keeps the sheet open for the next cost. */
  onSave: (cost: AddSplitCostRequest, another: boolean) => void;
  onDelete: () => void;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "split-cost-form". */
  testID?: string;
}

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

const METHODS = [
  { value: "equal", label: COPY.equal },
  { value: "shares", label: COPY.percentages },
  { value: "exact", label: COPY.exact },
] as const satisfies ReadonlyArray<{ value: SplitMethod; label: string }>;

/**
 * Adds or changes a cost in a native sheet, as web's dialog. It opens paid by the reader and split
 * equally between everyone, so most costs need an amount, a name and Save. Each person's part is
 * worked out by the finance engine from the cost's own id, as the server does, so what shows here
 * is what is saved.
 */
export function SplitCostForm({
  cost: latestCost,
  newId,
  idFor = (typed) => typed.id,
  group,
  todayIso,
  loadRates,
  offline = false,
  kept = false,
  saving = false,
  error = null,
  onSave,
  onDelete,
  onInvalid,
  onCancel,
  testID = "split-cost-form",
}: SplitCostFormProps) {
  const theme = useTheme();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme, textScale), [theme, textScale]);
  const stacked = useLargeText();
  const [cost] = useState(latestCost);
  const [what, setWhat] = useState(cost?.what ?? "");
  const [paidBy, setPaidBy] = useState(cost?.paidBy ?? group.you);
  const [firstDate] = useState(cost?.date ?? todayIso);
  // "" while the three boxes do not make a real date.
  const [date, setDate] = useState(firstDate);
  const price = usePrice({
    ownCurrency: group.currency,
    saved: cost,
    rates: { day: date || null, today: todayIso, costs: group.costs, load: loadRates },
  });
  const { amount } = price;
  const [method, setMethod] = useState<SplitMethod>(cost?.method ?? "equal");
  const [drafts, setDrafts] = useState(
    () => new Map(group.people.map((p) => [p.id, draftOf(cost, p)])),
  );
  const [percentages, setPercentages] = useState<ReadonlyMap<string, number | null>>(new Map());
  const [tried, setTried] = useState(false);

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
    (p) => !p.hasLeft || cost?.parts.some((part) => part.personId === p.id),
  );
  const payers = group.people.filter((p) => !p.hasLeft || p.id === cost?.paidBy);
  // Someone can join the group while the form is open.
  const draftFor = (person: SplitPersonDto) => drafts.get(person.id) ?? draftOf(cost, person);
  const included = people.filter((p) => draftFor(p).included);
  const includedIds = included.map((p) => p.id);
  const byPercentage = percentageSplit(includedIds, percentages, cost);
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
  const id = cost?.id ?? idFor(typed);
  const split =
    method === "shares" && byPercentage.problem
      ? { ok: false as const, problem: byPercentage.problem }
      : splitCost({ costId: id, amount: amount ?? Number.NaN, method, people: splitPeople });
  const partOf = new Map(split.ok ? split.parts.map((p) => [p.personId, p.amount]) : []);

  const whatLine = what.trim() ? undefined : COPY.whatMissing;
  const dateLine = date ? undefined : COPY.dateMissing;
  const splitLine =
    price.ready && !split.ok && split.problem.code !== "amount"
      ? splitProblemLine(split.problem, money)
      : undefined;
  const ready = price.ready && !whatLine && !dateLine && split.ok;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const setPerson = (person: SplitPersonDto, change: Partial<PersonDraft>) =>
    setDrafts((now) =>
      new Map(now).set(person.id, { ...(now.get(person.id) ?? draftOf(cost, person)), ...change }),
    );

  const blocked = offline && !kept;
  const submit = (another: boolean) => {
    if (saving || blocked) {
      return;
    }
    if (price.isLooking && !price.lines.asked && !whatLine && !dateLine) {
      setQueued({ fields, another, isDue: false });
      return;
    }
    setTried(true);
    if (ready) {
      onSave({ ...typed, id }, another);
    } else {
      onInvalid?.();
    }
  };

  // The rate a held save was waiting for has come, or cannot be had, and no other save is on its way.
  if (queued && !queued.isDue && !price.isLooking && !saving) {
    setQueued({ ...queued, isDue: true });
    // Whatever turns out to be missing is said.
    setTried(true);
  }
  const due = queued?.isDue ? queued : null;
  const sendDue = useEffectEvent((another: boolean) => {
    if (blocked) {
      return;
    }
    if (ready) {
      onSave({ ...typed, id }, another);
    } else {
      onInvalid?.();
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
        <View style={stacked ? styles.inputStacked : styles.input}>
          <CurrencyInput
            value={draft.amount}
            onValueChange={(value) => setPerson(person, { amount: value })}
            currency={group.currency}
            accessibilityLabel={partLabel(splitPersonName(person))}
            testID={`${testID}-part-${person.id}`}
          />
        </View>
      );
    }
    const part = partOf.get(person.id);
    const figure =
      part === undefined ? null : (
        <Text tabular testID={`${testID}-figure-${person.id}`}>
          {money(part)}
        </Text>
      );
    const hiddenAmount = (style: TextStyle) => (
      <Text
        tabular
        style={style}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {money(amount ?? 0)}
      </Text>
    );
    const figureOrItsPlace = figure ?? hiddenAmount(styles.heldFigure);
    return method === "shares" ? (
      <>
        {stacked ? (
          figureOrItsPlace
        ) : (
          <View style={styles.figureWithPercentage}>
            {hiddenAmount(styles.widestFigure)}
            {figureOrItsPlace}
          </View>
        )}
        <View style={stacked ? styles.inputStacked : styles.percentage}>
          <WholeNumberInput
            value={percentageOf.get(person.id) ?? null}
            onValueChange={(value) =>
              setPercentages((now) => typePercentage(now, includedIds, person.id, value))
            }
            suffix="%"
            accessibilityLabel={percentageLabel(splitPersonName(person))}
            testID={`${testID}-percentage-${person.id}`}
          />
        </View>
      </>
    ) : (
      figure
    );
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {cost ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert
          tone="info"
          message={blocked ? SAVE_NEEDS_CONNECTION : OFFLINE_EDITS.formNote}
          testID={`${testID}-offline`}
        />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.amount} error={shown(price.lines.asked)}>
        <CurrencyInput
          value={price.asked}
          onValueChange={price.setAsked}
          currency={price.currency}
          accessibilityLabel={COPY.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <FormField label={COPY.what} hint={COPY.whatHint} error={shown(whatLine)}>
        <TextField
          value={what}
          onChangeText={setWhat}
          accessibilityLabel={COPY.what}
          autoComplete="off"
          maxLength={SPLIT_WHAT_MAX}
          testID={`${testID}-what`}
        />
      </FormField>
      <CurrencyFields price={price} shown={shown} chargedHint={COPY.chargedHint} testID={testID} />
      <FormField label={COPY.paidBy}>
        <SelectField
          label={COPY.paidBy}
          options={payers.map((p) => ({ value: p.id, label: splitPersonName(p) }))}
          value={paidBy}
          onChange={setPaidBy}
          testID={`${testID}-paid-by`}
        />
      </FormField>
      <FormField label={COPY.date} error={shown(dateLine)}>
        <DateField
          label={COPY.date}
          value={firstDate}
          onValueChange={({ iso }) => setDate(iso ?? "")}
          testID={`${testID}-date`}
        />
      </FormField>
      <OptionList
        label={COPY.method}
        hint={method === "shares" ? COPY.percentagesHint : undefined}
        options={METHODS}
        value={method}
        onChange={setMethod}
        variant="segmented"
        testID={`${testID}-method`}
      />
      <View style={styles.people} testID={`${testID}-people`}>
        <Text textStyle="label.md">{COPY.people}</Text>
        {people.map((person) => {
          const draft = draftFor(person);
          return (
            <View
              key={person.id}
              style={
                stacked
                  ? styles.personStacked
                  : [styles.person, method === "shares" && styles.personWithPercentage]
              }
            >
              <View
                style={
                  stacked
                    ? styles.nameStacked
                    : [styles.name, method === "shares" && styles.nameWithPercentage]
                }
              >
                <TickBox
                  label={splitPersonName(person)}
                  checked={draft.included}
                  onChange={(next) => setPerson(person, { included: next })}
                  testID={`${testID}-person-${person.id}`}
                />
              </View>
              {personControl(person, draft)}
            </View>
          );
        })}
        {splitLine ? (
          <Text
            textStyle="body.sm"
            color={tried ? "danger" : "secondary"}
            tabular
            accessibilityLiveRegion="polite"
            testID={`${testID}-split`}
          >
            {splitLine}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button
          label={COPY.save}
          pending={saving || (queued !== null && !queued.isDue)}
          disabled={blocked}
          testID={`${testID}-submit`}
          onPress={() => submit(false)}
        />
        {cost ? (
          <Button
            label={COPY.delete}
            variant="dangerSubtle"
            disabled={saving || blocked}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : (
          <Button
            label={COPY.saveAndAdd}
            variant="secondary"
            disabled={saving || blocked}
            testID={`${testID}-another`}
            onPress={() => submit(true)}
          />
        )}
        <Button
          label={COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
