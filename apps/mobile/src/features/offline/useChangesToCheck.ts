/**
 * The changes kept on this phone that need the person (`outbox.ts` checks), as the items the
 * "Changes to check" box shows: what each is to, what happened, and the choices. A clash lists
 * only the fields changed to something else in both places, each with both values.
 */
import { formatCurrency, formatPercent } from "@flump/format";
import { QueryClientContext } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useContext, useMemo } from "react";
import type { ChangeToCheck, ClashField } from "../../components/ChangesToCheck/ChangesToCheck";
import { categoryLabel, FREQUENCY_OPTIONS } from "../../copy/budget";
import { EDIT_FIELD_LABELS, OFFLINE_EDITS } from "../../copy/offline";
import { fieldValues } from "../../data/outbox";
import type { Outbox, QueuedEdit } from "../../data/outbox";
import { useOutboxContext, useOutboxState } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";

const MONEY_FIELDS = new Set(["amount", "balance", "monthlyContribution", "creditLimit"]);
const PERCENT_FIELDS = new Set(["interestRate", "sharePercent"]);

/** One saved value as the person reads it: £40.00, 4.5%, Yes, Monthly. */
export function shownValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return OFFLINE_EDITS.none;
  }
  if (typeof value === "boolean") {
    return value ? OFFLINE_EDITS.yes : OFFLINE_EDITS.no;
  }
  const number = typeof value === "number" ? value : Number(value);
  if (MONEY_FIELDS.has(field) && Number.isFinite(number)) {
    return formatCurrency(number, "GBP", { fractionDigits: 2 });
  }
  if (PERCENT_FIELDS.has(field) && Number.isFinite(number)) {
    return formatPercent(number, { fractionDigits: 2 });
  }
  if (field === "frequency") {
    return FREQUENCY_OPTIONS.find((option) => option.value === value)?.label ?? String(value);
  }
  if (field === "category" && typeof value === "string") {
    return categoryLabel(value);
  }
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** The fields of a clash, as both sides hold them. */
export function clashFields(edit: QueuedEdit): Array<ClashField> {
  if (edit.check?.reason !== "clash") {
    return [];
  }
  return Object.entries(edit.check.theirs).map(([field, theirs]) => ({
    label: EDIT_FIELD_LABELS.get(field) ?? OFFLINE_EDITS.otherField,
    mine: shownValue(field, edit.body[field]),
    theirs: shownValue(field, theirs),
  }));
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
          fields: clashFields(edit),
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
  const outbox: Outbox | undefined = context?.outbox;
  return useMemo(
    () =>
      outbox && queryClient
        ? changesToCheck(
            edits,
            (edit) => changeName(queryClient, edit),
            (id, choice) => void outbox.resolve(id, choice),
          )
        : [],
    [edits, outbox, queryClient],
  );
}
