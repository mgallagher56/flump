import {
  EMPLOYMENT_TYPE_OPTIONS,
  formatPlans,
  PAY_BASIS_OPTIONS,
  PAY_FREQUENCY_OPTIONS,
  TAX_REGION_OPTIONS,
} from "@flump/copy/pay";
/**
 * The changes kept on this phone that need the person (`outbox.ts` checks), as the items the
 * "Changes to check" box shows: what each is to, what happened, and the choices. A clash lists
 * only the fields changed to something else in both places, each with both values.
 */
import {
  budgetMonthLabel,
  categoryLabel,
  DATES,
  exactMoney,
  FREQUENCY_OPTIONS,
} from "@flump/copy/budget";
import { PLAN_DETAILS } from "@flump/copy/retirement";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { moneyIn } from "@flump/copy/splitCosts";
import { isBudgetMonth } from "@flump/finance-engine/budget";
import { categorizeAccountType, isAskedAsOwed } from "@flump/finance-engine/check-in";
import { payFrequencyFromApi } from "@flump/finance-engine/pay";
import { formatCurrency, formatDate, formatMonthYear, formatPercent } from "@flump/format";
import { QueryClientContext } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import type { ChangeToCheck, ClashField } from "../../components/ChangesToCheck/ChangesToCheck";
import { EDIT_FIELD_LABELS, OFFLINE_EDITS } from "../../copy/offline";
import { MONTH_NAMES } from "../../copy/payoffGoal";
import { checkInMonthOf } from "../../data/checkInEdit";
import { fieldValues } from "../../data/outbox";
import type { EditFields, FieldValue, Outbox, QueuedEdit } from "../../data/outbox";
import { isPayNote } from "../../data/outboxKinds";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { readKeptCost } from "../../data/splitCostsKept";
import { useHideAmountsChoice } from "../../theme/hideAmounts";

const MONEY_FIELDS = new Set([
  "amount",
  "amountChanges",
  "balance",
  "monthlyContribution",
  "creditLimit",
  "annualSalary",
  "payDayAmount",
  "statePensionAnnualForecastGbp",
  "hourlyRate",
]);
/** Percentages saved as they read (4.5 is 4.5%). */
const PERCENT_FIELDS = new Set([
  "interestRate",
  "sharePercent",
  "pensionPercent",
  "pensionEmployerPercent",
]);
/** Rates saved as fractions (0.025 is 2.5%): the retirement plan's. */
const FRACTION_FIELDS = new Set(["inflationRate"]);
/** Months saved as "2027-04". */
const MONTH_FIELDS = new Set(["startMonth", "endMonth"]);
const DATE_FIELDS = new Set(["promoZeroPercentUntil", "fixedRateEndDate", "date"]);

const asPercent = (fraction: number) => formatPercent(fraction * 100, { fractionDigits: 2 });

/** The label a list of choices has in its form, by value. */
const OPTION_LABELS = new Map<string, ReadonlyArray<{ value: string; label: string }>>([
  ["employmentType", EMPLOYMENT_TYPE_OPTIONS],
  ["payFrequency", PAY_FREQUENCY_OPTIONS],
  ["payBasis", PAY_BASIS_OPTIONS],
  ["taxRegion", TAX_REGION_OPTIONS],
]);

/** One later amount of a budget entry: "£950 from April 2028"; null when it is not one. */
function shownChange(value: FieldValue): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const change = new Map<string, FieldValue>(Object.entries(value));
  const month = change.get("month");
  const amount = change.get("amount");
  return isBudgetMonth(month) && typeof amount === "number"
    ? `${exactMoney(amount)} ${DATES.from.toLowerCase()} ${budgetMonthLabel(month)}`
    : null;
}

const shownDueMonth = (value: FieldValue): string | null =>
  (typeof value === "number" && MONTH_NAMES[value - 1]) || null;

/** A yearly amount of the retirement plan with its age: "£20,000 from age 75"; null when not one. */
function shownAmountFromAge(value: FieldValue): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const step = new Map<string, FieldValue>(Object.entries(value));
  const age = step.get("fromAge");
  const yearly = step.get("yearlyAmount");
  return typeof age === "number" && typeof yearly === "number"
    ? `${formatCurrency(yearly, undefined, { fractionDigits: 0 })} ${PLAN_DETAILS.spendingFromAge.toLowerCase()} ${age}`
    : null;
}

function shownFinalSalary(value: FieldValue): string | null {
  const amount = shownAmountFromAge(value);
  if (amount === null || typeof value !== "object" || value === null) {
    return null;
  }
  const pension = new Map<string, FieldValue>(Object.entries(value));
  const words = PLAN_DETAILS.finalSalaryShown;
  const paidIn = pension.get("paidFromSalary") === true ? `, ${words.fromPay}` : "";
  return `${amount} (${pension.get("risesWithPrices") === true ? words.rises : words.level}${paidIn})`;
}

/** `Array.isArray` reads a read-only list as one of anything; this keeps what it holds. */
const isFieldList = (value: FieldValue): value is ReadonlyArray<FieldValue> => Array.isArray(value);

/** A list of changes by its own words, "None" when empty, null when one is not known. */
const shownList = (value: ReadonlyArray<FieldValue>, show: (item: FieldValue) => string | null) => {
  const items = value.map(show);
  return items.length === 0 ? OFFLINE_EDITS.none : items.includes(null) ? null : items.join(", ");
};

/** A list or group of values, as the person reads it; null when it is not one this knows. */
function shownSet(field: string, value: FieldValue): string | null {
  if (isFieldList(value)) {
    if (field === "studentLoanPlans") {
      return value.length === 0 ? OFFLINE_EDITS.none : formatPlans(value.map(String));
    }
    if (field === "excludedAccountIds") {
      return value.length === 0 ? OFFLINE_EDITS.none : OFFLINE_EDITS.accountsLeftOut(value.length);
    }
    if (field === "amountChanges") {
      return shownList(value, shownChange);
    }
    if (field === "dueMonths") {
      return shownList(value, shownDueMonth);
    }
    if (field === "spendingSteps") {
      return shownList(value, shownAmountFromAge);
    }
    if (field === "finalSalaryPensions") {
      return shownList(value, shownFinalSalary);
    }
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const group = new Map<string, FieldValue>(Object.entries(value));
  if (field === "growthRates") {
    const rates = ["lower", "middle", "higher"].map((band) => group.get(band));
    return rates.every((rate) => typeof rate === "number")
      ? rates.map((rate) => asPercent(Number(rate))).join(", ")
      : null;
  }
  if (field === "target") {
    const yearly = group.get("yearlyAmount");
    if (group.get("kind") === "typed" && typeof yearly === "number") {
      return formatCurrency(yearly, undefined, { fractionDigits: 0 });
    }
    return group.get("kind") === "budget" ? OFFLINE_EDITS.targetFromBudget : null;
  }
  return null;
}

/** A yes or no field in the words its form uses. */
function shownChoice(field: string, value: boolean): string {
  if (field === "isEssential") {
    return value ? OFFLINE_EDITS.essential : OFFLINE_EDITS.flexible;
  }
  if (field === "isIncome") {
    return value ? OFFLINE_EDITS.moneyIn : OFFLINE_EDITS.moneyOut;
  }
  return value ? OFFLINE_EDITS.on : OFFLINE_EDITS.off;
}

/** One saved value as the person reads it: £40.00, 4.50%, Essential, Monthly, 1 Mar 2027. */
export function shownValue(field: string, value: FieldValue | undefined): string {
  if (value === null || value === undefined || value === "") {
    return OFFLINE_EDITS.none;
  }
  if (typeof value === "boolean") {
    return shownChoice(field, value);
  }
  if (typeof value === "object") {
    // A list or group this does not know is named as changed, never spelt out as code.
    return shownSet(field, value) ?? OFFLINE_EDITS.otherValue;
  }
  const number = typeof value === "number" ? value : Number(value);
  if (MONEY_FIELDS.has(field) && Number.isFinite(number)) {
    return formatCurrency(number, undefined, { fractionDigits: 2 });
  }
  if (PERCENT_FIELDS.has(field) && Number.isFinite(number)) {
    return formatPercent(number, { fractionDigits: 2 });
  }
  if (FRACTION_FIELDS.has(field) && Number.isFinite(number)) {
    return asPercent(number);
  }
  const option = OPTION_LABELS.get(field)?.find((candidate) => candidate.value === value);
  if (option) {
    return option.label;
  }
  if (MONTH_FIELDS.has(field) && isBudgetMonth(value)) {
    return budgetMonthLabel(value);
  }
  if (DATE_FIELDS.has(field)) {
    return formatDate(String(value), { placeholder: String(value) });
  }
  if (field === "frequency") {
    return FREQUENCY_OPTIONS.find((option) => option.value === value)?.label ?? String(value);
  }
  if (field === "ownership") {
    return value === "joint" ? OFFLINE_EDITS.joint : OFFLINE_EDITS.sole;
  }
  if (field === "category" && typeof value === "string") {
    return categoryLabel(value);
  }
  return String(value);
}

/**
 * How often pay arrives is sent as two fields and is one answer to the person, so a clash on either
 * shows it once, in the form's words ("Twice a month"). A half that does not clash is the same on
 * both sides.
 */
function withOneFrequency(mine: EditFields, theirs: EditFields) {
  if (!("payFrequency" in theirs || "paidTwiceAMonth" in theirs)) {
    return { mine, theirs };
  }
  const { paidTwiceAMonth: _twice, payFrequency: _often, ...rest } = theirs;
  return {
    mine: { ...mine, payFrequency: payFrequencyFromApi(mine) },
    theirs: { ...rest, payFrequency: payFrequencyFromApi({ ...mine, ...theirs }) },
  };
}

/**
 * The fields of a clash, as both sides hold them; money is the mask while amounts are hidden. In a
 * check-in each field is an account's balance for the month, labelled with the account's name.
 */
export function clashFields(
  edit: QueuedEdit,
  hidden = false,
  accountName: (id: string) => string | null = () => null,
  asksOwed: (id: string) => boolean = () => false,
): Array<ClashField> {
  if (edit.check?.reason !== "clash") {
    return [];
  }
  const isCheckIn = edit.kind === "checkIn.save";
  const { mine: body, theirs: saved } = withOneFrequency(edit.body, edit.check.theirs);
  // When new pay began goes with the pay it is for, and Flump holds none to set beside it.
  const compared = Object.entries(saved).filter(([field]) => !isPayNote(field));
  return compared.map(([field, theirs]) => {
    const money = isCheckIn || MONEY_FIELDS.has(field);
    // A debt the check-in asks for as what is owed, so both figures read as it does: positive.
    const owed = isCheckIn && asksOwed(field);
    const asAsked = (value: FieldValue | undefined) =>
      owed && typeof value === "number" ? Math.abs(value) : value;
    const shown = (value: FieldValue | undefined) => {
      if (money && hidden) {
        return HIDE_AMOUNTS.mask;
      }
      // An account is kept by its id, which says nothing to the person: show its name.
      return field === "taxPotAccountId" && typeof value === "string"
        ? (accountName(value) ?? OFFLINE_EDITS.accountNotListed)
        : shownValue(isCheckIn ? "balance" : field, asAsked(value));
    };
    const label = isCheckIn
      ? (accountName(field) ?? EDIT_FIELD_LABELS.get("balance"))
      : EDIT_FIELD_LABELS.get(field);
    return {
      label: label ?? OFFLINE_EDITS.otherField,
      mine: shown(body[field]),
      theirs: shown(theirs),
      money,
    };
  });
}

/** An account's name as this phone has it, or null. */
export function accountName(queryClient: QueryClient, id: string): string | null {
  const row = queryClient
    .getQueryData<ReadonlyArray<{ id?: string }>>(queryKeys.accounts())
    ?.find((candidate) => candidate.id === id);
  const name = fieldValues(row)?.name;
  return typeof name === "string" && name.trim().length > 0 ? name.trim() : null;
}

/**
 * Whether the check-in asks for this account's figure as what is owed (a positive amount), by the
 * check-in's own rule (`isAskedAsOwed`): a debt, a mortgage or a student loan. False when this phone has no type.
 */
export function accountAsksOwed(queryClient: QueryClient, id: string): boolean {
  const row = queryClient
    .getQueryData<ReadonlyArray<{ id?: string }>>(queryKeys.accounts())
    ?.find((candidate) => candidate.id === id);
  const type = fieldValues(row)?.type;
  return typeof type === "string" && isAskedAsOwed(categorizeAccountType(type));
}

/** What a change is to: the row's name as this phone has it, else "this budget entry". */
export function changeName(queryClient: QueryClient, edit: QueuedEdit): string {
  if (edit.kind === "checkIn.save") {
    const month = checkInMonthOf(edit.target);
    const name = month ? formatMonthYear(`${month}-01`, { month: "long" }) : null;
    return name && edit.body.checkIn !== true && edit.body.complete !== true
      ? OFFLINE_EDITS.thisEarlierMonth(name)
      : OFFLINE_EDITS.thisCheckIn(name);
  }
  if (edit.kind === "profile.update") {
    return OFFLINE_EDITS.thisProfile;
  }
  if (edit.kind === "retirementPlan.update") {
    return OFFLINE_EDITS.thisPlan;
  }
  if (edit.kind.startsWith("workLog.")) {
    const row = queryClient
      .getQueryData<ReadonlyArray<{ id?: string }>>(queryKeys.workLogs())
      ?.find((candidate) => candidate.id === edit.target);
    const description = edit.body.description ?? fieldValues(row)?.description;
    return typeof description === "string" && description.trim().length > 0
      ? description.trim()
      : OFFLINE_EDITS.thisWorkLog;
  }
  if (edit.kind === "splitCost.add") {
    return typeof edit.body.what === "string" ? edit.body.what : OFFLINE_EDITS.thisCost;
  }
  const isBudget = edit.kind.startsWith("budget.");
  const key = isBudget ? queryKeys.budgetEntries() : queryKeys.accounts();
  const row = queryClient
    .getQueryData<ReadonlyArray<{ id?: string }>>(key)
    ?.find((candidate) => candidate.id === edit.target);
  const name = edit.body.name ?? fieldValues(row)?.name ?? edit.base?.name;
  if (typeof name === "string" && name.trim().length > 0) {
    return name.trim();
  }
  return isBudget ? OFFLINE_EDITS.thisEntry : OFFLINE_EDITS.thisAccount;
}

/** A cost goes from its group once refused, so the line says how much it was, to add again. */
function refusedLine(edit: QueuedEdit, what: string, hidden: boolean): string {
  const kept = readKeptCost(edit);
  if (!kept) {
    return OFFLINE_EDITS.refused(what);
  }
  const amount = hidden ? HIDE_AMOUNTS.mask : moneyIn(kept.group.currency)(kept.cost.amount);
  return OFFLINE_EDITS.costRefused(what, amount);
}

/** Each waiting change that needs the person, oldest first, with its choices. */
export function changesToCheck(
  edits: ReadonlyArray<QueuedEdit>,
  nameOf: (edit: QueuedEdit) => string,
  choose: (id: string, choice: "mine" | "theirs") => void,
  hidden = false,
  nameOfAccount: (id: string) => string | null = () => null,
  asksOwed: (id: string) => boolean = () => false,
): Array<ChangeToCheck> {
  const items: Array<ChangeToCheck> = [];
  for (const edit of edits) {
    const check = edit.check;
    if (!check) {
      continue;
    }
    const what = nameOf(edit);
    const mine = () => choose(edit.id, "mine");
    const theirs = () => choose(edit.id, "theirs");
    switch (check.reason) {
      case "clash":
        items.push({
          id: edit.id,
          message: OFFLINE_EDITS.clash(what),
          fields: clashFields(edit, hidden, nameOfAccount, asksOwed),
          actions: [
            { label: OFFLINE_EDITS.keepMine, onPress: mine },
            { label: OFFLINE_EDITS.keepTheirs, onPress: theirs },
          ],
        });
        break;
      case "maybeSaved":
        items.push({
          id: edit.id,
          message:
            edit.kind === "splitCost.add"
              ? OFFLINE_EDITS.costMaybeAdded(what)
              : OFFLINE_EDITS.maybeSaved(what),
          actions: [
            { label: OFFLINE_EDITS.alreadyThere, onPress: theirs },
            { label: OFFLINE_EDITS.addAgain, onPress: mine },
          ],
        });
        break;
      case "gone":
        items.push({
          id: edit.id,
          // Nothing deletes a cost not yet sent: what is gone is its group, for this person.
          message:
            edit.kind === "splitCost.add"
              ? OFFLINE_EDITS.groupGone(what)
              : OFFLINE_EDITS.gone(what),
          actions: [{ label: OFFLINE_EDITS.discard, onPress: theirs }],
        });
        break;
      case "unmatched":
        items.push({
          id: edit.id,
          message: OFFLINE_EDITS.unmatched(what),
          actions: [{ label: OFFLINE_EDITS.discard, onPress: theirs }],
        });
        break;
      case "refused":
        items.push({
          id: edit.id,
          message: refusedLine(edit, what, hidden),
          actions: [{ label: OFFLINE_EDITS.discard, onPress: theirs }],
        });
        break;
    }
  }
  return items;
}

/** The changes to check now, for the box above the page; empty with no outbox. */
export function useChangesToCheck(): Array<ChangeToCheck> {
  const context = useOutboxContext();
  const { edits } = useOutboxState();
  // Read from context, not useQueryClient: outside a provider (a screen test) there is no outbox either.
  const queryClient = useContext(QueryClientContext);
  // The person's Hide amounts choice: this box shows on every page, so it follows the choice.
  const hidden = useHideAmountsChoice()?.on === true;
  const outbox: Outbox | undefined = context?.outbox;
  return useMemo(
    () =>
      outbox && queryClient
        ? changesToCheck(
            edits,
            (edit) => changeName(queryClient, edit),
            (id, choice) => void outbox.resolve(id, choice),
            hidden,
            (id) => accountName(queryClient, id),
            (id) => accountAsksOwed(queryClient, id),
          )
        : [],
    [edits, outbox, queryClient, hidden],
  );
}
