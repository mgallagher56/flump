import { categorizeAccountType } from "../account-category.js";
import { addCheckInMonths } from "../check-in.js";
import { HELD_GROUPS, OWED_GROUPS } from "../snapshot-holdings.js";
import type { HeldGroup, OwedGroup } from "../snapshot-holdings.js";
import type { NetWorthPoint } from "../snapshots.js";
import { sumOf } from "./types.js";
import type {
  HomeChartAccount,
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartMonth,
  HomeChartPart,
} from "./types.js";

/** The groups accounts are split into: the same ones as Net worth history. */
export const HOME_CHART_GROUPS = [...HELD_GROUPS, ...OWED_GROUPS] as const;
export type HomeChartGroup = HeldGroup | OwedGroup;

const OWED: ReadonlySet<HomeChartGroup> = new Set(OWED_GROUPS);
const HELD: ReadonlySet<string> = new Set(HELD_GROUPS);

export const isOwedGroup = (group: HomeChartGroup): boolean => OWED.has(group);

const isHeldGroup = (category: string): category is HeldGroup => HELD.has(category);

/** One account in one month. What is owed is a positive amount. */
export interface AccountAmount {
  accountId: string;
  name: string;
  group: HomeChartGroup;
  value: number;
}

export interface AccountMonth {
  month: HomeChartMonth;
  /** No balance was recorded that month: its amounts are from an earlier one. */
  carried: boolean;
  amounts: Array<AccountAmount>;
}

/** An account under £0 that is not a debt counts with the debts, as it does in net worth. */
function groupOf(type: string | null | undefined, owed: boolean, value: number): HomeChartGroup {
  const category = categorizeAccountType(type);
  if (owed) {
    return category === "mortgages" || category === "studentLoans" ? category : "debts";
  }
  if (value < 0) {
    return "debts";
  }
  return isHeldGroup(category) ? category : "other";
}

type AccountIndex = ReadonlyMap<string, HomeChartAccount>;

const indexOf = (accounts: ReadonlyArray<HomeChartAccount>): AccountIndex =>
  new Map(accounts.map((account) => [String(account.id).toLowerCase(), account]));

function amountOf(index: AccountIndex, id: string, value: number, owed: boolean): AccountAmount {
  const account = index.get(id.toLowerCase());
  return {
    accountId: id,
    name: account?.name || "Account",
    group: groupOf(account?.type, owed, value),
    value: Math.abs(value),
  };
}

/** What each open account stands at today. */
export function amountsToday(data: HomeChartSavedData): Array<AccountAmount> {
  const index = indexOf(data.accounts);
  return data.balances.map(({ accountId, value, owed }) => amountOf(index, accountId, value, owed));
}

/** Drops the accounts left out by their own id or by their group. */
export const withoutLeftOut = (
  amounts: ReadonlyArray<AccountAmount>,
  { leftOut }: Pick<HomeChartChoice, "leftOut">,
): Array<AccountAmount> =>
  amounts.filter(
    ({ accountId, group }) => !leftOut.includes(accountId) && !leftOut.includes(group),
  );

export const totalOwned = (amounts: ReadonlyArray<AccountAmount>): number =>
  sumOf(amounts.map(({ group, value }) => (isOwedGroup(group) ? 0 : value)));

export const totalOwed = (amounts: ReadonlyArray<AccountAmount>): number =>
  sumOf(amounts.map(({ group, value }) => (isOwedGroup(group) ? value : 0)));

/** Each group with an amount, in the fixed order, so a group keeps its colour. */
export function groupTotals(
  amounts: ReadonlyArray<AccountAmount>,
): Array<{ group: HomeChartGroup; total: number }> {
  return HOME_CHART_GROUPS.flatMap((group) => {
    const total = sumOf(amounts.map((a) => (a.group === group ? a.value : 0)));
    return total > 0 ? [{ group, total }] : [];
  });
}

/** Largest first within what is owned, then within what is owed. */
export const accountParts = (amounts: ReadonlyArray<AccountAmount>): Array<HomeChartPart> =>
  [...amounts]
    .sort(
      (a, b) =>
        Number(isOwedGroup(a.group)) - Number(isOwedGroup(b.group)) ||
        b.value - a.value ||
        a.name.localeCompare(b.name, "en-GB"),
    )
    .map(({ accountId, name, group, value }) => ({
      key: accountId,
      name,
      amount: value,
      owed: isOwedGroup(group),
      group,
    }));

const groupPart = (
  group: HomeChartGroup,
  amount: number,
  amounts: ReadonlyArray<AccountAmount>,
): HomeChartPart => ({
  key: group,
  name: null,
  amount,
  owed: isOwedGroup(group),
  within: accountParts(amounts.filter((a) => a.group === group)),
});

export const groupParts = (amounts: ReadonlyArray<AccountAmount>): Array<HomeChartPart> =>
  groupTotals(amounts).map(({ group, total }) => groupPart(group, total, amounts));

/**
 * The parts of a chart over time, at today's amounts. One that has since been paid off, closed or
 * emptied stays at £0, so it can still be named as left out and put back.
 */
export function partsOverMonths(
  months: ReadonlyArray<AccountMonth>,
  by: "group" | "account",
): Array<HomeChartPart> {
  const now = months.at(-1)?.amounts ?? [];
  const known = new Map(
    months.flatMap(({ amounts }) => amounts.map((a) => [a.accountId, { ...a, value: 0 }])),
  );
  for (const amount of now) {
    known.set(amount.accountId, amount);
  }
  const every = [...known.values()];
  if (by === "account") {
    return accountParts(every);
  }
  const held = new Set(
    months.flatMap(({ amounts }) =>
      amounts.flatMap(({ group, value }) => (value > 0 ? [group] : [])),
    ),
  );
  return HOME_CHART_GROUPS.flatMap((group) =>
    held.has(group)
      ? [groupPart(group, sumOf(now.map((a) => (a.group === group ? a.value : 0))), every)]
      : [],
  );
}

/**
 * The months a chart covers: from the first recorded month in the span to this month. A month with
 * nothing recorded before that is dropped, so a change always starts at a balance the person gave.
 * Null with fewer than two months.
 */
export function monthsCovered(
  series: ReadonlyArray<NetWorthPoint>,
  months: number | null,
): Array<NetWorthPoint> | null {
  const last = series.at(-1);
  if (!last) {
    return null;
  }
  const from = months ? addCheckInMonths(last.month, -months) : "";
  const inSpan = series.filter(({ month }) => month >= from);
  const covered = inSpan.slice(inSpan.findIndex(({ allCarried }) => !allCarried));
  return covered.length > 1 && covered.some(({ allCarried }) => !allCarried) ? covered : null;
}

/** The months a chart covers, split by account with the ones left out taken away. */
export function accountMonths(
  data: HomeChartSavedData,
  choice: Pick<HomeChartChoice, "leftOut" | "months">,
): Array<AccountMonth> | null {
  const covered = monthsCovered(data.series, choice.months ?? null);
  if (!covered) {
    return null;
  }
  const index = indexOf(data.accounts);
  return covered.map(({ month, allCarried, accounts }) => ({
    month,
    carried: allCarried,
    amounts: withoutLeftOut(
      accounts.map((a) => amountOf(index, a.accountId, a.value, a.isLiability)),
      choice,
    ),
  }));
}
