import { categorizeAccountType } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import { formatWorkingPounds } from "./figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";
import { netWorthLeftOutNote } from "./net-worth-basis.js";
import type { NetWorthLeftOut } from "./net-worth-basis.js";
import type { NetWorthPoint } from "./snapshots.js";

/**
 * Where money is held, and what is owed, month by month (E30 v2: allocation over time and debt
 * paydown). Pure selectors over the `NetWorthPoint` series from `selectNetWorthSeries` (through
 * `selectSavedNetWorthSeries` on the web), so joint shares, the net worth basis and carry-forward
 * are already applied and every figure adds up to that month's net worth:
 *
 * - What you own: every account with a value of zero or more that is not a debt, by group (cash,
 *   savings, investments, pensions, property, other). The groups add up to the month's total owned.
 * - What you owe: debts (cards, loans, overdrafts), mortgages and, when the basis counts them,
 *   student loans. An account below zero that is not a debt (an overdrawn current account) counts
 *   as a debt, as it does in net worth, so what you own minus what you owe is net worth.
 *
 * A month with no recorded balance is `carried` (`allCarried` in the series, the net worth chart's
 * rule); its figures are carried forward (or, in the series' last month, the saved balances),
 * never recorded ones. A month with some rows but not one for every account is not `carried`, and
 * `someCarried` says that part of it is carried forward (saved balances in the last month).
 */

/** The groups what you own is split into, in the order they are shown. */
export const HELD_GROUPS = [
  "cash",
  "savings",
  "investments",
  "pensions",
  "property",
  "other",
] as const;

export type HeldGroup = (typeof HELD_GROUPS)[number];

/** The groups what you owe is split into, in the order they are shown. */
export const OWED_GROUPS = ["debts", "mortgages", "studentLoans"] as const;

export type OwedGroup = (typeof OWED_GROUPS)[number];

/** An account as the selectors read it: its id (any case) and its type. */
export interface HoldingsAccount {
  id?: string | number | null;
  type?: string | null;
}

export interface HoldingsMonth {
  /** "YYYY-MM". */
  month: string;
  /** No balance was recorded this month: the figures are carried forward or saved balances. */
  carried: boolean;
  /** At least one account owned this month has no row for it (carried forward or saved). */
  someCarried: boolean;
  /** What you own: the sum of `amounts`. */
  total: number;
  amounts: Record<HeldGroup, number>;
  /** Each group's amount as a fraction of `total` (0.4512 is 45.12%), or null when `total` is 0. */
  shares: Record<HeldGroup, number | null>;
}

export interface HoldingsOverTime {
  months: Array<HoldingsMonth>;
  /** Groups with an amount above zero in at least one month, in `HELD_GROUPS` order. */
  groups: Array<HeldGroup>;
  /** The last month (the series' end), or null with no months. */
  latest: HoldingsMonth | null;
  /** The group with the largest amount in `latest` (the first in order on a tie), or null. */
  largest: HeldGroup | null;
  /** How `latest.total` and its shares are worked out, or null with no months. */
  working: FigureWorking | null;
}

export interface DebtsMonth {
  month: string;
  carried: boolean;
  /** At least one account owed this month has no row for it (carried forward or saved). */
  someCarried: boolean;
  /** What you owe: the sum of `amounts`, each a positive amount owed. */
  total: number;
  amounts: Record<OwedGroup, number>;
}

export interface DebtsOverTime {
  months: Array<DebtsMonth>;
  /** Groups with an amount above zero in at least one month, in `OWED_GROUPS` order. */
  groups: Array<OwedGroup>;
  first: DebtsMonth | null;
  last: DebtsMonth | null;
  /** `last.total` minus `first.total`, whether up or down; null with fewer than two months. */
  change: number | null;
  /** How `last.total` is worked out, with the first month's total in a note; null with none. */
  working: FigureWorking | null;
}

/** The groups a chart draws, and the rest it draws as one "Everything else" series. */
export interface HoldingsChartGroups {
  /** Drawn as their own series, in `HELD_GROUPS` order. */
  shown: Array<HeldGroup>;
  /** Drawn together as one "Everything else" series (always holds "other" when not empty). */
  rest: Array<HeldGroup>;
}

export interface OverTimeOptions {
  /** False for a series that ends at an earlier month than the current one ("Your year"). */
  endsAtSavedBalances?: boolean;
}

const round2 = (n: number): number => Math.round(n * 100) / 100 || 0;

let monthFormatter: Intl.DateTimeFormat | null = null;

/** "November 2026" (en-GB) for a series month ("YYYY-MM", always valid there). */
function monthName(key: string): string {
  monthFormatter ??= new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return monthFormatter.format(
    new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1)),
  );
}

const HELD_PART_LABELS: Record<HeldGroup, string> = {
  cash: "in cash",
  savings: "in savings",
  investments: "in investments",
  pensions: "in pensions",
  property: "in property",
  other: "in other accounts",
};

const OWED_PART_LABELS: Record<OwedGroup, string> = {
  debts: "in debts",
  mortgages: "in mortgages",
  studentLoans: "in student loans",
};

const OWED_NOTE_WORDS: Record<OwedGroup, string> = {
  debts: "debts",
  mortgages: "mortgages",
  studentLoans: "student loans",
};

const emptyHeld = (): Record<HeldGroup, number> => ({
  cash: 0,
  savings: 0,
  investments: 0,
  pensions: 0,
  property: 0,
  other: 0,
});

const emptyOwed = (): Record<OwedGroup, number> => ({ debts: 0, mortgages: 0, studentLoans: 0 });

/** Account id (lower case, as in the series) to its type. */
function typesById(accounts: ReadonlyArray<HoldingsAccount>): Map<string, string | null> {
  const types = new Map<string, string | null>();
  // An account with no id lands under a key no series account has ("undefined"), so it is
  // never read: no guard is needed.
  for (const a of accounts) {
    types.set(String(a.id).toLowerCase(), a.type ?? null);
  }
  return types;
}

const HELD_BY_CATEGORY: Partial<Record<AccountCategory, HeldGroup>> = {
  cash: "cash",
  savings: "savings",
  investments: "investments",
  pensions: "pensions",
  property: "property",
  other: "other",
};

/**
 * The held group for an account's type. Debts, mortgages and counted student loans are always
 * owed in the series (`isLiability`), so only the six held categories reach this; anything else
 * (an account the list does not know) is "other", as the series counts it as owned.
 */
function heldGroup(type: string | null | undefined): HeldGroup {
  return HELD_BY_CATEGORY[categorizeAccountType(type)] ?? "other";
}

function owedGroup(type: string | null | undefined): OwedGroup {
  const category = categorizeAccountType(type);
  if (category === "mortgages") {
    return "mortgages";
  }
  if (category === "studentLoans") {
    return "studentLoans";
  }
  return "debts";
}

interface MonthSplit {
  held: Record<HeldGroup, number>;
  owed: Record<OwedGroup, number>;
  /** An account that is not a debt sat below zero, and was counted with what you owe. */
  belowZero: boolean;
  /** An owned account's figure is carried forward (no row this month). */
  heldCarried: boolean;
  /** An owed account's figure (or one below zero) is carried forward. */
  owedCarried: boolean;
}

/** One month split into held and owed groups, each rounded to the penny. */
function splitMonth(point: NetWorthPoint, types: Map<string, string | null>): MonthSplit {
  const held = emptyHeld();
  const owed = emptyOwed();
  let belowZero = false;
  let heldCarried = false;
  let owedCarried = false;
  for (const a of point.accounts) {
    // An account standing at zero hides no amount, so it never makes the month look unrecorded.
    const carried = a.carried && a.value !== 0;
    const type = types.get(a.accountId.toLowerCase());
    if (a.isLiability) {
      owed[owedGroup(type)] += Math.abs(a.value);
      owedCarried ||= carried;
      continue;
    }
    if (a.value >= 0) {
      held[heldGroup(type)] += a.value;
      heldCarried ||= carried;
    } else {
      owed.debts += -a.value;
      owedCarried ||= carried;
      belowZero = true;
    }
  }
  for (const g of HELD_GROUPS) {
    held[g] = round2(held[g]);
  }
  for (const g of OWED_GROUPS) {
    owed[g] = round2(owed[g]);
  }
  return { held, owed, belowZero, heldCarried, owedCarried };
}

const sumOf = <K extends string>(amounts: Record<K, number>, keys: ReadonlyArray<K>): number =>
  round2(keys.reduce((sum, k) => sum + amounts[k], 0));

/**
 * How the last month's figures were found when some or all have no row: the series' last month
 * uses the saved balances (`selectSavedNetWorthSeries`), so the note never calls them recorded. A
 * series cut short at an earlier month (a past year) uses another month's balance instead: the one
 * before, or the first recorded for an account already held (`heldBefore`).
 */
function carriedNote(
  month: { month: string; carried: boolean; someCarried: boolean },
  savedBalances: boolean,
) {
  if (!savedBalances) {
    return month.carried || month.someCarried
      ? `Accounts with no check-in in ${monthName(month.month)} show their balance from another month.`
      : null;
  }
  if (month.carried) {
    return `${monthName(month.month)} has no check-in yet, so its figures are your saved balances.`;
  }
  return month.someCarried
    ? `Accounts with no check-in in ${monthName(month.month)} show their saved balances.`
    : null;
}

/** The note for the month the working explains, when an account sat below zero that month. */
const belowZeroNote = (month: string): string =>
  `In ${monthName(month)}, an account below zero counts with what you owe, as it does in net worth.`;

/**
 * What you own each month, split by group, with each group's share of the total. Months come in
 * series order. The working explains the last month: its groups added up, and how a share is
 * worked out.
 */
export function selectHoldingsOverTime(
  series: ReadonlyArray<NetWorthPoint>,
  accounts: ReadonlyArray<HoldingsAccount>,
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
  { endsAtSavedBalances = true }: OverTimeOptions = {},
): HoldingsOverTime {
  const types = typesById(accounts);
  let lastBelowZero = false;
  const months = series.map((point): HoldingsMonth => {
    const { held, belowZero, heldCarried } = splitMonth(point, types);
    lastBelowZero = belowZero;
    const total = sumOf(held, HELD_GROUPS);
    const share = (g: HeldGroup): number | null =>
      total > 0 ? Math.round((held[g] / total) * 10_000) / 10_000 : null;
    const shares: Record<HeldGroup, number | null> = {
      cash: share("cash"),
      savings: share("savings"),
      investments: share("investments"),
      pensions: share("pensions"),
      property: share("property"),
      other: share("other"),
    };
    return {
      month: point.month,
      carried: point.allCarried,
      someCarried: heldCarried,
      total,
      amounts: held,
      shares,
    };
  });
  const groups = HELD_GROUPS.filter((g) => months.some((m) => m.amounts[g] > 0));
  const latest = months.at(-1) ?? null;
  let largest: HeldGroup | null = null;
  if (latest && latest.total > 0) {
    for (const g of HELD_GROUPS) {
      if (largest === null || latest.amounts[g] > latest.amounts[largest]) {
        largest = g;
      }
    }
  }
  let working: FigureWorking | null = null;
  if (latest) {
    const parts: Array<FigureWorkingPart> = groups.map((g) => ({
      labelKey: g,
      label: HELD_PART_LABELS[g],
      sign: "+",
      amount: latest.amounts[g],
    }));
    const notes = [
      latest.total > 0
        ? `Each share is that amount divided by ${formatWorkingPounds(latest.total)}, the total.`
        : null,
      carriedNote(latest, endsAtSavedBalances),
      lastBelowZero ? belowZeroNote(latest.month) : null,
      netWorthLeftOutNote(leftOut),
    ].filter((n): n is string => n !== null);
    working = {
      kind: "sum",
      figureLabel: "what you own",
      resultName: `What you own in ${monthName(latest.month)}`,
      parts,
      total: latest.total,
      notes: notes.length > 0 ? notes : undefined,
    };
  }
  return { months, groups, latest, largest, working };
}

/**
 * What you owe each month: debts, mortgages and (when the basis counts them) student loans, and
 * the change from the first month to the last, current minus previous whether up or down. The
 * working explains the last month's total and states the first month's in a note.
 */
export function selectDebtsOverTime(
  series: ReadonlyArray<NetWorthPoint>,
  accounts: ReadonlyArray<HoldingsAccount>,
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
  { endsAtSavedBalances = true }: OverTimeOptions = {},
): DebtsOverTime {
  const types = typesById(accounts);
  let lastBelowZero = false;
  const months = series.map((point): DebtsMonth => {
    const { owed, belowZero, owedCarried } = splitMonth(point, types);
    lastBelowZero = belowZero;
    return {
      month: point.month,
      carried: point.allCarried,
      someCarried: owedCarried,
      total: sumOf(owed, OWED_GROUPS),
      amounts: owed,
    };
  });
  const groups = OWED_GROUPS.filter((g) => months.some((m) => m.amounts[g] > 0));
  const first = months[0] ?? null;
  const last = months.at(-1) ?? null;
  const change = first && last && months.length > 1 ? round2(last.total - first.total) : null;
  let working: FigureWorking | null = null;
  if (last) {
    const parts: Array<FigureWorkingPart> = groups.map((g) => ({
      labelKey: g,
      label: OWED_PART_LABELS[g],
      sign: "+",
      amount: last.amounts[g],
    }));
    const firstNote =
      first && first !== last
        ? `In ${monthName(first.month)} you owed ${formatWorkingPounds(first.total)}${
            groups.length > 1
              ? `: ${groups
                  .map((g) => `${formatWorkingPounds(first.amounts[g])} in ${OWED_NOTE_WORDS[g]}`)
                  .join(", ")}`
              : ""
          }.`
        : null;
    const notes = [
      firstNote,
      carriedNote(last, endsAtSavedBalances),
      lastBelowZero ? belowZeroNote(last.month) : null,
      // A child's money is only ever savings, so what is owed has nothing to say about it.
      netWorthLeftOutNote(leftOut.filter((item) => item !== "childSavings")),
    ].filter((n): n is string => n !== null);
    working = {
      kind: "sum",
      figureLabel: "what you owe",
      resultName: `What you owe in ${monthName(last.month)}`,
      parts,
      total: last.total,
      notes: notes.length > 0 ? notes : undefined,
    };
  }
  return { months, groups, first, last, change, working };
}

/**
 * Which groups a chart of what you own draws on their own, at most `maxSeries` series in all
 * (UX C3: 4 on a wide screen, 3 on a phone). When the groups fit, each is drawn. Otherwise the
 * largest groups in the last month (other than "other", the first in order on a tie) are kept,
 * one fewer than `maxSeries`, and every other group, "other" included, is drawn as one
 * "Everything else". `shown` is largest first in the last month, the order the panels are drawn in;
 * "other" and the rest always come last.
 */
export function selectHoldingsChartGroups(
  holdings: Pick<HoldingsOverTime, "groups" | "latest">,
  maxSeries: number,
): HoldingsChartGroups {
  const limit = Math.max(2, Number.isFinite(maxSeries) ? Math.trunc(maxSeries) : 2);
  const { groups, latest } = holdings;
  // The sort is stable, so groups of equal size keep their order.
  const named: Array<HeldGroup> = largestFirst(
    groups.filter((g): g is HeldGroup => g !== "other"),
    latest?.amounts,
  );
  if (groups.length <= limit) {
    return { shown: [...named, ...groups.filter((g) => g === "other")], rest: [] };
  }
  const shown = named.slice(0, limit - 1);
  return { shown, rest: groups.filter((g) => !shown.includes(g)) };
}

/** The kinds of debt in the order their panels are drawn: largest first in the last month. */
export const selectDebtsChartGroups = (
  debts: Pick<DebtsOverTime, "groups" | "last">,
): Array<OwedGroup> => largestFirst(debts.groups, debts.last?.amounts);

function largestFirst<G extends string>(
  groups: ReadonlyArray<G>,
  amounts: Readonly<Record<G, number>> | undefined,
): Array<G> {
  const amount = (g: G) => amounts?.[g] ?? 0;
  return [...groups].sort((a, b) => amount(b) - amount(a));
}

/** One month's total for the groups a chart draws together as "Everything else". */
export function holdingsRestAmount(
  month: Pick<HoldingsMonth, "amounts">,
  rest: ReadonlyArray<HeldGroup>,
): number {
  return round2(rest.reduce((sum, g) => sum + month.amounts[g], 0));
}
