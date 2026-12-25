import { categorizeAccountType } from "./account-category.js";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { budgetFiguresFromRows } from "./budget-page.js";
import type { BudgetPageRows } from "./budget-page.js";
import { payoffGoalDebtFromAccount, payoffMonthsByAccount } from "./debt-payoff-goal.js";
import { debtMonthInterest } from "./debt-payoff.js";
import { isFigureKnown } from "./picture/figure.js";
import { debtPaymentMatcher } from "./picture/selectors/account-link-offers.js";
import { budgetRowMonthly } from "./picture/selectors/budget-totals.js";
import { budgetLinkAccountMonthly } from "./picture/selectors/linked-budget-rows.js";
import type { PortfolioSnapshot, RawAccount } from "./portfolio.js";
import { addGoalMonths, goalMonthOf, goalTitle, selectSavingsGoals } from "./savings-goals.js";
import type { GoalMonth, SavingsGoalRecord } from "./savings-goals.js";
import { monthlyRateFromAer } from "./savings-interest.js";
import { GOAL_SEARCH_MONTHS } from "./savings-page.js";
import { addUkCalendarMonths } from "./uk-tax-year-calendar.js";

export type GoalOrderKind = "goal" | "debt";

export interface GoalOrderEntry {
  kind: GoalOrderKind;
  id: string;
}

export type SavedGoalOrder = ReadonlyArray<{ kind: string; id: string }>;

interface GoalOrderItemBase extends GoalOrderEntry {
  name: string;
  accountId: string;
  paidNow: number;
  ownDate: string | null;
  inBudget: boolean;
}

export interface GoalOrderGoal extends GoalOrderItemBase {
  kind: "goal";
  target: number;
  balance: number;
  rate: number;
}

export interface GoalOrderDebt extends GoalOrderItemBase {
  kind: "debt";
  owed: number;
  apr: number | null;
  dealEnds: string | null;
}

export type GoalOrderItem = GoalOrderGoal | GoalOrderDebt;

export type GoalOrderTime =
  | { status: "months"; months: number; reachBy: GoalMonth; assumedRate: boolean }
  | { status: "no-estimate" }
  | { status: "no-rate" }
  | { status: "waits"; on: string };

export interface GoalOrderRow {
  item: GoalOrderItem;
  now: GoalOrderTime;
  inOrder: GoalOrderTime | null;
}

export type GoalOrderBlock =
  | { reason: "left-over-not-set"; names: Array<string> }
  | { reason: "no-money-in" }
  | { reason: "payment-not-in-budget"; items: Array<GoalOrderEntry & { name: string }> };

export interface GoalOrderFacts {
  items: Array<GoalOrderItem>;
  leftOver: number | null;
  hasIncome: boolean;
  notSet: Array<string>;
  withoutAmount: Array<string>;
  today: Date;
}

export interface GoalsInOrder {
  eachMonth: number;
  blocked: GoalOrderBlock | null;
  order: Array<GoalOrderRow>;
  notInOrder: Array<GoalOrderRow>;
}

type EntryLike = SavedGoalOrder[number];

const sameEntry = (a: EntryLike, b: EntryLike): boolean => a.kind === b.kind && a.id === b.id;

const CLEARED = 0.01;
const pence = (n: number): number => Math.round(n * 100);

function runMonths(
  items: ReadonlyArray<GoalOrderItem>,
  eachMonth: number,
  today: Date,
): Array<{ months: number | null; assumedRate: boolean }> {
  const results = items.map(() => ({ months: null as number | null, assumedRate: false }));
  const pots = new Map<string, { balance: number; growth: number; paid: number }>();
  const owed = new Map<string, number>();
  for (const item of items) {
    if (item.kind === "goal") {
      pots.set(item.accountId, {
        balance: item.balance,
        growth: 1 + monthlyRateFromAer(item.rate),
        paid: item.paidNow,
      });
    } else {
      owed.set(item.id, item.owed);
    }
  }
  for (let month = 1; month <= GOAL_SEARCH_MONTHS; month++) {
    if (results.every((result) => result.months !== null)) {
      break;
    }
    const onDate = addUkCalendarMonths(today, month);
    for (const pot of pots.values()) {
      pot.balance = pot.balance * pot.growth + pot.paid;
    }
    let left = eachMonth;
    for (const [index, item] of items.entries()) {
      const result = results[index];
      if (result?.months !== null) {
        continue;
      }
      if (item.kind === "goal") {
        const pot = pots.get(item.accountId);
        if (!pot) {
          continue;
        }
        const added = Math.min(left, Math.max(0, item.target - pot.balance));
        pot.balance += added;
        left -= added;
        if (pot.balance >= item.target) {
          result.months = month;
        }
        continue;
      }
      const balance = owed.get(item.id) ?? 0;
      const { interest, revertAssumed } = debtMonthInterest(
        { balance, apr: Math.max(0, item.apr ?? 0), promoExpiryDate: item.dealEnds ?? undefined },
        onDate,
      );
      result.assumedRate ||= revertAssumed;
      const afterOwn = Math.max(0, balance + interest - item.paidNow);
      const added = Math.min(left, afterOwn);
      left -= added;
      owed.set(item.id, afterOwn - added);
      if (afterOwn - added <= CLEARED) {
        result.months = month;
      }
    }
  }
  return results;
}

const hasNoRate = (item: GoalOrderItem): boolean => item.kind === "debt" && item.apr === null;

function timesFor(
  items: ReadonlyArray<GoalOrderItem>,
  eachMonth: number,
  today: Date,
): Array<GoalOrderTime> {
  const stop = items.findIndex(hasNoRate);
  const known = stop === -1 ? items : items.slice(0, stop);
  const start = goalMonthOf(today);
  const times = runMonths(known, eachMonth, today).map(({ months, assumedRate }): GoalOrderTime =>
    months === null
      ? { status: "no-estimate" }
      : { status: "months", months, reachBy: addGoalMonths(start, months), assumedRate },
  );
  const waitsOn = items[stop];
  if (waitsOn) {
    times.push({ status: "no-rate" });
    for (const item of items.slice(stop + 1)) {
      times.push(hasNoRate(item) ? { status: "no-rate" } : { status: "waits", on: waitsOn.name });
    }
  }
  return times;
}

const timeNow = (item: GoalOrderItem, today: Date): GoalOrderTime =>
  timesFor([item], 0, today)[0] ?? { status: "no-estimate" };

function blockOf(
  facts: GoalOrderFacts,
  ordered: ReadonlyArray<GoalOrderItem>,
): GoalOrderBlock | null {
  if (facts.leftOver === null) {
    return { reason: "left-over-not-set", names: facts.notSet };
  }
  if (!facts.hasIncome) {
    return { reason: "no-money-in" };
  }
  const unsure = ordered.flatMap(({ inBudget, kind, id, name }) =>
    inBudget ? [] : [{ kind, id, name }],
  );
  return unsure.length > 0 ? { reason: "payment-not-in-budget", items: unsure } : null;
}

function orderedItems(
  items: ReadonlyArray<GoalOrderItem>,
  order: SavedGoalOrder,
): Array<GoalOrderItem> {
  const found = order.flatMap((entry) => items.find((item) => sameEntry(item, entry)) ?? []);
  return [...new Set(found)];
}

export function currentGoalOrder(
  items: ReadonlyArray<GoalOrderItem>,
  order: SavedGoalOrder,
): Array<GoalOrderEntry> {
  return orderedItems(items, order).map(({ kind, id }) => ({ kind, id }));
}

/** What to save: `shown`, with each saved entry the page had no row for left in its place. */
export function goalOrderToKeep(
  {
    items,
    saved,
    shown,
  }: {
    items: ReadonlyArray<GoalOrderItem>;
    saved: SavedGoalOrder;
    shown: ReadonlyArray<GoalOrderEntry>;
  },
  limit: number,
): Array<GoalOrderEntry> {
  if (shown.length === 0) {
    return [];
  }
  const kept = [...shown];
  for (const [index, { kind, id }] of saved.entries()) {
    const hasRow = items.some((item) => sameEntry(item, { kind, id }));
    if (!hasRow && (kind === "goal" || kind === "debt") && kept.length < limit) {
      kept.splice(index, 0, { kind, id });
    }
  }
  return kept;
}

export function selectGoalsInOrder(facts: GoalOrderFacts, order: SavedGoalOrder): GoalsInOrder {
  const ordered = orderedItems(facts.items, order);
  const blocked = blockOf(facts, ordered);
  const eachMonth = Math.max(0, facts.leftOver ?? 0);
  const times = blocked ? [] : timesFor(ordered, eachMonth, facts.today);
  return {
    eachMonth,
    blocked,
    order: ordered.map((item, index) => ({
      item,
      now: timeNow(item, facts.today),
      inOrder: times[index] ?? null,
    })),
    notInOrder: facts.items
      .filter((item) => !ordered.includes(item))
      .map((item) => ({ item, now: timeNow(item, facts.today), inOrder: null })),
  };
}

export interface GoalOrderChange {
  item: GoalOrderItem;
  saved: GoalOrderTime | null;
  tried: GoalOrderTime | null;
  monthsLater: number | null;
}

export function compareGoalOrders(
  facts: GoalOrderFacts,
  saved: SavedGoalOrder,
  tried: SavedGoalOrder,
): Array<GoalOrderChange> {
  const savedRows = selectGoalsInOrder(facts, saved).order;
  return selectGoalsInOrder(facts, tried).order.map(({ item, inOrder }) => {
    const before = savedRows.find((row) => sameEntry(row.item, item))?.inOrder ?? null;
    return {
      item,
      saved: before,
      tried: inOrder,
      monthsLater:
        before?.status === "months" && inOrder?.status === "months"
          ? inOrder.months - before.months
          : null,
    };
  });
}

function paymentInBudget(
  rows: ReadonlyArray<BudgetEntryItem>,
  snapshot: PortfolioSnapshot,
): (accountId: string) => boolean {
  const matchDebt = debtPaymentMatcher(snapshot);
  const paidMonthly = new Map(
    snapshot
      .getResolvedAccounts()
      .map((account) => [account.id, budgetLinkAccountMonthly(account) ?? 0]),
  );
  const counted = new Set(
    rows.flatMap((row) => {
      if (row.notSet) {
        return [];
      }
      if (row.linkAccountId) {
        return [row.linkAccountId];
      }
      const [id, ...others] = matchDebt(row)?.accountIds ?? [];
      const holdsPayment =
        id !== undefined && pence(budgetRowMonthly(row)) >= pence(paidMonthly.get(id) ?? 0);
      return holdsPayment && others.length === 0 ? [id] : [];
    }),
  );
  return (accountId) => counted.has(accountId);
}

const isOpen = (account: RawAccount): boolean => !account.closedOn;

export function goalOrderFactsFromRows(
  rows: BudgetPageRows & { goals: ReadonlyArray<SavingsGoalRecord> },
): GoalOrderFacts {
  const { accounts, details, snapshot, figures } = budgetFiguresFromRows(rows);
  const open = accounts.filter(isOpen);
  const inBudget = paymentInBudget(figures.linked.rows, snapshot);
  const byId = new Map(open.map((account) => [String(account.id ?? ""), account]));
  const { goals } = selectSavingsGoals({
    accounts: open,
    details,
    goals: rows.goals,
    today: goalMonthOf(rows.today),
  });

  const items: Array<GoalOrderItem> = [];
  const withoutAmount: Array<string> = [];
  for (const goal of goals) {
    if (goal.target === null) {
      withoutAmount.push(goalTitle(goal));
      continue;
    }
    if (goal.time.status === "reached") {
      continue;
    }
    const account = byId.get(goal.accountId);
    const paidNow = Math.max(0, Number(account?.monthlyContribution) || 0);
    items.push({
      kind: "goal",
      id: goal.id,
      name: goal.label ?? goal.accountName,
      accountId: goal.accountId,
      paidNow,
      ownDate: goal.targetDate,
      inBudget: paidNow === 0 || inBudget(goal.accountId),
      target: goal.target,
      balance: goal.saved,
      rate: Math.max(0, Number(account?.interestRate) || 0),
    });
  }

  const payoffDates = payoffMonthsByAccount(rows.goals, open);
  for (const account of open) {
    if (categorizeAccountType(account.type) !== "debt") {
      continue;
    }
    const debt = payoffGoalDebtFromAccount(account);
    if (debt.balance <= CLEARED) {
      continue;
    }
    const paidNow = debt.monthlyPayment ?? 0;
    items.push({
      kind: "debt",
      id: debt.id,
      name: debt.name,
      accountId: debt.id,
      paidNow,
      ownDate: payoffDates[debt.id] ?? null,
      inBudget: paidNow === 0 || inBudget(debt.id),
      owed: debt.balance,
      apr: debt.apr,
      dealEnds: debt.promoZeroPercentUntil ?? null,
    });
  }

  const totals = figures.budget;
  return {
    items,
    leftOver: isFigureKnown(totals) ? totals.value.surplus : null,
    hasIncome: isFigureKnown(totals) && totals.value.hasIncome,
    notSet: figures.linked.rows.flatMap((row) => (row.notSet ? [row.name] : [])),
    withoutAmount,
    today: rows.today,
  };
}

export type GoalOrderMove = "up" | "down" | "add" | "take-out";

export function moveInGoalOrder(
  order: ReadonlyArray<GoalOrderEntry>,
  entry: GoalOrderEntry,
  move: GoalOrderMove,
): Array<GoalOrderEntry> {
  const { kind, id } = entry;
  const others = order.filter((other) => !sameEntry(other, entry));
  if (move === "take-out") {
    return others;
  }
  const from = order.findIndex((other) => sameEntry(other, entry));
  if (move === "add" || from === -1) {
    return from === -1 && move === "add" ? [...others, { kind, id }] : [...order];
  }
  others.splice(Math.max(0, from + (move === "up" ? -1 : 1)), 0, { kind, id });
  return others;
}

export const sameGoalOrder = (a: SavedGoalOrder, b: SavedGoalOrder): boolean =>
  a.length === b.length &&
  a.every((entry, index) => {
    const other = b[index];
    return other !== undefined && sameEntry(entry, other);
  });
