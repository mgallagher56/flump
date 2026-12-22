import type {
  AddSplitCostRequest,
  SplitCostDto,
  SplitGroupResponse,
  SplitPersonDto,
} from "@flump/api-contract";
import { SPLIT_WHAT_MAX } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  amountProblem,
  convertedLine,
  moneyIn,
  partLabel,
  rateLabel,
  sharesLabel,
  SPLIT_COST_FORM as COPY,
  splitCurrencyOptions,
  splitPersonName,
  splitProblemLine,
} from "@flump/copy/splitCosts";
import { convertCost, lastRate, splitCost } from "@flump/finance-engine/split-costs";
import type { SplitMethod } from "@flump/finance-engine/split-costs";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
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
  group: SplitGroupResponse;
  /** Today in London, "YYYY-MM-DD": a new cost's date. */
  todayIso: string;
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

const METHODS = [
  { value: "equal", label: COPY.equal },
  { value: "shares", label: COPY.shares },
  { value: "exact", label: COPY.exact },
] as const satisfies ReadonlyArray<{ value: SplitMethod; label: string }>;

const RATE_CHOICES = [
  { value: "rate", label: COPY.byRate },
  { value: "charged", label: COPY.byCharged },
] as const;

/**
 * Adds or changes a cost in a native sheet, as web's dialog. It opens paid by the reader and split
 * equally between everyone, so most costs need an amount, a name and Save. Each person's part is
 * worked out by the finance engine from the cost's own id, as the server does, so what shows here
 * is what is saved.
 */
export function SplitCostForm({
  cost,
  newId,
  group,
  todayIso,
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
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const id = cost?.id ?? newId;
  const [currency, setCurrency] = useState(cost?.original?.currency ?? group.currency);
  // The amount as paid: in `currency`, which is the group's own unless another was chosen.
  const [paid, setPaid] = useState<number | null>(cost?.original?.amount ?? cost?.amount ?? null);
  const [byRate, setByRate] = useState(cost?.original ? cost.original.rate !== null : true);
  const [rate, setRate] = useState<number | null>(cost?.original?.rate ?? null);
  const [charged, setCharged] = useState<number | null>(cost?.original ? cost.amount : null);
  const [what, setWhat] = useState(cost?.what ?? "");
  const [paidBy, setPaidBy] = useState(cost?.paidBy ?? group.you);
  const [firstDate] = useState(cost?.date ?? todayIso);
  // "" while the three boxes do not make a real date.
  const [date, setDate] = useState(firstDate);
  const [method, setMethod] = useState<SplitMethod>(cost?.method ?? "equal");
  const [drafts, setDrafts] = useState(
    () => new Map(group.people.map((p) => [p.id, draftOf(cost, p)])),
  );
  const [tried, setTried] = useState(false);

  const money = moneyIn(group.currency);
  const abroad = currency !== group.currency;
  const converted = paid !== null && rate !== null ? convertCost(paid, rate) : null;
  const ownAmount = byRate ? converted : charged;
  const amount = abroad ? ownAmount : paid;

  // Someone who has left stays on a cost they were in, and is not offered on any other.
  const people = group.people.filter(
    (p) => !p.hasLeft || cost?.parts.some((part) => part.personId === p.id),
  );
  const payers = group.people.filter((p) => !p.hasLeft || p.id === cost?.paidBy);
  // Someone can join the group while the form is open.
  const draftFor = (person: SplitPersonDto) => drafts.get(person.id) ?? draftOf(cost, person);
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
  const dateLine = date ? undefined : COPY.dateMissing;
  const amountReady = !paidLine && !rateLine && !chargedLine;
  const splitLine =
    amountReady && !split.ok && split.problem.code !== "amount"
      ? splitProblemLine(split.problem, money)
      : undefined;
  const ready = amountReady && !whatLine && !dateLine && split.ok;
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
    setTried(true);
    if (!ready || paid === null || amount === null) {
      onInvalid?.();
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
    return method === "shares" ? (
      <>
        {figure}
        <View style={stacked ? styles.inputStacked : styles.shares}>
          <WholeNumberInput
            value={draft.shares}
            onValueChange={(value) => setPerson(person, { shares: value })}
            accessibilityLabel={sharesLabel(splitPersonName(person))}
            testID={`${testID}-shares-${person.id}`}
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
      <FormField label={COPY.amount} error={shown(paidLine)}>
        <CurrencyInput
          value={paid}
          onValueChange={setPaid}
          currency={currency}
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
      <FormField label={COPY.currency}>
        <SelectField
          label={COPY.currency}
          options={splitCurrencyOptions(currency)}
          value={currency}
          onChange={(next) => {
            setCurrency(next);
            setRate(lastRate(group.costs, next));
          }}
          testID={`${testID}-currency`}
        />
      </FormField>
      {abroad ? (
        <OptionList
          label={COPY.rateChoice}
          options={RATE_CHOICES}
          value={byRate ? "rate" : "charged"}
          onChange={(value) => setByRate(value === "rate")}
          testID={`${testID}-rate-choice`}
        />
      ) : null}
      {abroad && byRate ? (
        <FormField
          label={rateLabel(currency, group.currency)}
          hint={converted === null ? undefined : convertedLine(money(converted))}
          error={shown(rateLine)}
        >
          <PercentInput
            value={rate}
            onValueChange={setRate}
            decimals={6}
            suffix={null}
            accessibilityLabel={rateLabel(currency, group.currency)}
            testID={`${testID}-rate`}
          />
        </FormField>
      ) : null}
      {abroad && !byRate ? (
        <FormField label={COPY.charged} hint={COPY.chargedHint} error={shown(chargedLine)}>
          <CurrencyInput
            value={charged}
            onValueChange={setCharged}
            currency={group.currency}
            accessibilityLabel={COPY.charged}
            testID={`${testID}-charged`}
          />
        </FormField>
      ) : null}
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
        hint={method === "shares" ? COPY.sharesHint : undefined}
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
            <View key={person.id} style={stacked ? styles.personStacked : styles.person}>
              <View style={stacked ? styles.nameStacked : styles.name}>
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
          pending={saving}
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
