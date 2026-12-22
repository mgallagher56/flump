/**
 * Costs added to a group while Flump could not be reached (`outbox.ts`): how each is kept, and how
 * it is drawn over the group as Flump last sent it. The group's read itself is never written to, so
 * what is sealed for offline reading is only ever what Flump sent.
 */
import { AddSplitCostRequest } from "@flump/api-contract";
import type { SplitCostDto, SplitGroupResponse, SplitGroupSummaryDto } from "@flump/api-contract";
import { groupStanding, splitCost } from "@flump/finance-engine/split-costs";
import { fieldValues } from "./outbox";
import type { EditFields, QueuedEdit } from "./outbox";

/** The group a cost is kept for, in the currency its amount was typed in. */
export type KeptFor = Pick<SplitGroupResponse, "id" | "currency">;

/** A cost as the outbox keeps it: what is sent, and the group it goes to. */
export function keptCostBody(group: KeptFor, cost: AddSplitCostRequest): EditFields {
  const { people, ...rest } = AddSplitCostRequest.parse(cost);
  // `fieldValues` leaves out what is not given: a person split equally has no shares or amount.
  return {
    ...fieldValues(rest),
    people: people.map((p) => fieldValues(p)),
    group: group.id,
    currency: group.currency,
  };
}

/** The group and the cost of a kept edit, or null when it is not one that can be sent. */
export function readKeptCost(
  edit: QueuedEdit,
): { group: KeptFor; cost: AddSplitCostRequest } | null {
  const { group, currency, ...body } = edit.body;
  const cost = AddSplitCostRequest.safeParse(body);
  return edit.kind === "splitCost.add" &&
    typeof group === "string" &&
    typeof currency === "string" &&
    cost.success
    ? { group: { id: group, currency }, cost: cost.data }
    : null;
}

/**
 * The cost with this id while it waits to be sent. One that needs the person (`check`) waits for
 * their answer, not to be sent: a cost Flump shows under that id is then simply the group's.
 */
export const keptCost = (edits: ReadonlyArray<QueuedEdit>, id: string): QueuedEdit | undefined =>
  edits.find((edit) => edit.kind === "splitCost.add" && edit.target === id && !edit.check);

/** Never sent, so it can still be changed or thrown away here. Once sent, Flump may have it. */
export const isStillHere = (edit: QueuedEdit): boolean => edit.sentAt === undefined && !edit.check;

/** The cost as Flump will save it: each part worked out by the same engine, from the same id. */
function asCost(edit: QueuedEdit, cost: AddSplitCostRequest, you: string): SplitCostDto | null {
  const split = splitCost({
    costId: cost.id,
    amount: cost.amount,
    method: cost.method,
    people: cost.people,
  });
  if (!split.ok) {
    return null;
  }
  const made = new Date(edit.queuedAt).toISOString();
  const shares = new Map(cost.people.map((p) => [p.personId, p.shares ?? null]));
  return {
    id: cost.id,
    what: cost.what,
    amount: cost.amount,
    paidBy: cost.paidBy,
    date: cost.date,
    method: cost.method,
    parts: split.parts.map(({ personId, amount }) => ({
      personId,
      amount,
      shares: cost.method === "shares" ? (shares.get(personId) ?? null) : null,
    })),
    original: cost.original ?? null,
    addedBy: you,
    createdAt: made,
    updatedAt: made,
  };
}

/**
 * `group` with the costs waiting to go to it, newest day first as Flump lists them. One that needs
 * the person (`check`) is left out: Flump does not have it, and may never, so nobody owes for it.
 * So is one typed in a currency the group no longer uses: its amount means nothing here.
 */
export function withKeptCosts(
  group: SplitGroupResponse,
  edits: ReadonlyArray<QueuedEdit>,
): SplitGroupResponse {
  const people = new Set(group.people.map((p) => p.id));
  const saved = new Set(group.costs.map((c) => c.id));
  const kept = edits.flatMap((edit) => {
    const read = readKeptCost(edit);
    if (
      !read ||
      edit.check ||
      read.group.id !== group.id ||
      read.group.currency !== group.currency
    ) {
      return [];
    }
    // Already there: its send landed, and only the answer was lost.
    if (saved.has(read.cost.id)) {
      return [];
    }
    const cost = asCost(edit, read.cost, group.you);
    // Somebody in it has been taken out of the group since: Flump will refuse it, and says so then.
    const known =
      cost && people.has(cost.paidBy) && cost.parts.every((part) => people.has(part.personId));
    return known ? [cost] : [];
  });
  if (kept.length === 0) {
    return group;
  }
  // The one added last comes first within a day. The sort keeps the order of equal days.
  const costs = [...kept.reverse(), ...group.costs].sort((a, b) => b.date.localeCompare(a.date));
  return { ...group, costs };
}

const pennies = (amount: number) => Math.round(amount * 100);
/** `now` with what a figure went up by, from `before` to `after`. */
const plus = (now: number, after: number, before: number) =>
  (pennies(now) + pennies(after) - pennies(before)) / 100;

/**
 * The group's line in the list, with the costs waiting to go to it counted in. `groupIsNewer`: the
 * group was read after the list, so the line follows the group.
 */
export function summaryWithKept(
  summary: SplitGroupSummaryDto,
  group: SplitGroupResponse | undefined,
  edits: ReadonlyArray<QueuedEdit>,
  groupIsNewer: boolean,
): SplitGroupSummaryDto {
  if (!group) {
    return summary;
  }
  if (groupIsNewer) {
    const shown = withKeptCosts(group, edits);
    const { you, allSettled } = groupStanding(shown);
    return {
      ...summary,
      costCount: shown.costs.length,
      yourCost: you.cost,
      yourBalance: you.balance,
      allSettled,
    };
  }
  // One sent with no answer may be in this newer list already, and only the group can tell.
  const shown = withKeptCosts(group, edits.filter(isStillHere));
  if (shown === group) {
    return summary;
  }
  const before = groupStanding(group);
  const after = groupStanding(shown);
  // Only what the kept costs add: the list may have been read after the group was.
  return {
    ...summary,
    costCount: summary.costCount + shown.costs.length - group.costs.length,
    yourCost: plus(summary.yourCost, after.you.cost, before.you.cost),
    yourBalance: plus(summary.yourBalance, after.you.balance, before.you.balance),
    allSettled: after.allSettled,
  };
}
