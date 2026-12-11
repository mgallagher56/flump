/**
 * The changes kept on this phone that need the person (`outbox.ts` checks), as the items the
 * "Changes to check" box shows: what each is to, what happened, and the choices. A clash lists
 * only the fields changed to something else in both places, each with both values.
 */
import { formatCurrency, formatDate, formatPercent } from "@flump/format";
import { QueryClientContext } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import type { ChangeToCheck, ClashField } from "../../components/ChangesToCheck/ChangesToCheck";
import { categoryLabel, FREQUENCY_OPTIONS } from "../../copy/budget";
import { EDIT_FIELD_LABELS, OFFLINE_EDITS } from "../../copy/offline";
import { HIDE_AMOUNTS } from "../../copy/settings";
import { fieldValues } from "../../data/outbox";
import type { FieldValue, Outbox, QueuedEdit } from "../../data/outbox";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";
import { useHideAmountsChoice } from "../../theme/hideAmounts";

const MONEY_FIELDS = new Set(["amount", "balance", "monthlyContribution", "creditLimit"]);
const PERCENT_FIELDS = new Set(["interestRate", "sharePercent"]);
const DATE_FIELDS = new Set(["promoZeroPercentUntil", "fixedRateEndDate"]);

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
  const number = typeof value === "number" ? value : Number(value);
  if (MONEY_FIELDS.has(field) && Number.isFinite(number)) {
    return formatCurrency(number, "GBP", { fractionDigits: 2 });
  }
  if (PERCENT_FIELDS.has(field) && Number.isFinite(number)) {
    return formatPercent(number, { fractionDigits: 2 });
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

/** The fields of a clash, as both sides hold them; money is the mask while amounts are hidden. */
export function clashFields(edit: QueuedEdit, hidden = false): Array<ClashField> {
  if (edit.check?.reason !== "clash") {
    return [];
  }
  return Object.entries(edit.check.theirs).map(([field, theirs]) => {
    const money = MONEY_FIELDS.has(field);
    const shown = (value: FieldValue | undefined) =>
      money && hidden ? HIDE_AMOUNTS.mask : shownValue(field, value);
    return {
      label: EDIT_FIELD_LABELS.get(field) ?? OFFLINE_EDITS.otherField,
      mine: shown(edit.body[field]),
      theirs: shown(theirs),
      money,
    };
  });
}

/** What a change is to: the row's name as this phone has it, else "This budget entry". */
export function changeName(queryClient: QueryClient, edit: QueuedEdit): string {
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

/** Each waiting change that needs the person, oldest first, with its choices. */
export function changesToCheck(
  edits: ReadonlyArray<QueuedEdit>,
  nameOf: (edit: QueuedEdit) => string,
  choose: (id: string, choice: "mine" | "theirs") => void,
  hidden = false,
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
          fields: clashFields(edit, hidden),
          actions: [
            { label: OFFLINE_EDITS.keepMine, onPress: mine },
            { label: OFFLINE_EDITS.keepTheirs, onPress: theirs },
          ],
        });
        break;
      case "maybeSaved":
        items.push({
          id: edit.id,
          message: OFFLINE_EDITS.maybeSaved(what),
          actions: [
            { label: OFFLINE_EDITS.alreadyThere, onPress: theirs },
            { label: OFFLINE_EDITS.addAgain, onPress: mine },
          ],
        });
        break;
      case "gone":
        items.push({
          id: edit.id,
          message: OFFLINE_EDITS.gone(what),
          actions: [{ label: OFFLINE_EDITS.discard, onPress: theirs }],
        });
        break;
      case "refused":
        items.push({
          id: edit.id,
          message: OFFLINE_EDITS.refused(what),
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
          )
        : [],
    [edits, outbox, queryClient, hidden],
  );
}
