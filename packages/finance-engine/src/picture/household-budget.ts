import { countsTowardBreathingRoom } from "../account-category.js";
import type { BudgetEntryItem } from "../ai-context-pack.js";
import { budgetLineTiming } from "../budget-dates.js";
import type { OriginalAmount } from "../household-currency.js";
import { PortfolioSnapshot } from "../portfolio.js";
import type { RawAccount } from "../portfolio.js";
import { getUkMonth } from "../uk-tax-year-calendar.js";
import { financialPictureInputFromRows, linkedBudgetRowsFor } from "./build.js";
import type { FinancialPictureRows } from "./build.js";
import { budgetRowMonthly, SAVINGS_CATEGORY } from "./selectors/budget-totals.js";
import { essentialCommitments } from "./selectors/commitments.js";
import { isHomeMortgage, selectHousingPayment } from "./selectors/housing-cost.js";
import { monthsOfCoverFor } from "./selectors/months-of-cover.js";

/**
 * E34 C5: the household's shared budget and shared breathing room (plan
 * docs/audit/plans/E34-C5-plan.md). Pure. Who may be read, and which lines and accounts are
 * shared, is decided by the caller: nothing here can tell "not shared" from "does not exist" (G3).
 *
 * - No income. An income line is never one of a person's shareable lines, so no household figure
 *   holds, or can be used to work out, either person's pay.
 * - A joint line or account counts at its owner's own share, as in their own budget and as the
 *   household net worth counts a joint account. Two people's copies then add up to the whole.
 * - Each line is rounded to the penny and the totals add the rounded lines, so what is on screen
 *   adds up.
 * - Every amount handed to `combineHouseholdBudget` is in one currency. A line or account kept in
 *   another is converted first (`convertBudgetRows`), so two currencies are never added.
 */

/**
 * The key of the line that reads the saved rent or mortgage. One key whether Budget adds it or the
 * person linked a line of their own to it: Budget moves between the two on its own, and a share must
 * not come or go with it. A budget holds at most one.
 */
export const HOUSEHOLD_HOUSING_LINE = "housing";

/** One of a person's own spending lines, as their Budget page works it out. */
export interface HouseholdOwnBudgetLine {
  /** The budget entry's id, or `HOUSEHOLD_HOUSING_LINE`. */
  line: string;
  name: string;
  category: string;
  /** Part of a joint cost, or read from a joint account. */
  joint: boolean;
  /** This month, at the person's share; null when it does not count this month or is not set. */
  monthly: number | null;
  /** The line's last month has passed. */
  ended: boolean;
  /** The line as the figures count it this month; null exactly when `monthly` is. */
  row: BudgetEntryItem | null;
  /**
   * The currencies its amount was read in: the person's own, or that of the account a linked line
   * reads. More than one only for housing that adds mortgages kept in different currencies.
   */
  keptIn: ReadonlyArray<string>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const lineKey = (row: BudgetEntryItem): string =>
  row.linked === "housing" ? HOUSEHOLD_HOUSING_LINE : (row.linkedRowId ?? row.id);

const isJointLine = (row: BudgetEntryItem): boolean =>
  row.ownership === "joint" ||
  // A linked line: null is a housing figure that adds mortgages held at different shares.
  (row.notSet !== true && row.sourceSharePercent !== undefined && row.sourceSharePercent !== 100);

/** One person's saved rows, as the shared budget reads them. */
export type HouseholdBudgetRows = Pick<
  FinancialPictureRows,
  "profile" | "accounts" | "budgetEntries"
>;

/** The currency of an account. One saved without any is in its owner's own. */
const accountCurrency = (account: RawAccount, currency: string): string =>
  account.currency || currency;

/** Which currencies each line's amount is read in (`HouseholdOwnBudgetLine.keptIn`). */
function lineCurrencies(
  input: ReturnType<typeof financialPictureInputFromRows>,
  currency: string,
): (row: BudgetEntryItem) => Array<string> {
  const byId = new Map(input.accounts.map((a) => [a.id, accountCurrency(a, currency)]));
  const snapshot = new PortfolioSnapshot(input.accounts, input.details);
  const housing = selectHousingPayment(input.profile, snapshot, input.accounts, input.budget);
  const housingIn =
    housing?.source === "accounts"
      ? input.accounts.filter(isHomeMortgage).map((a) => accountCurrency(a, currency))
      : [currency];
  return (row) => {
    if (row.linked === "housing") {
      return [...new Set(housingIn)].sort();
    }
    return [(row.linked && row.linkAccountId && byId.get(row.linkAccountId)) || currency];
  };
}

/**
 * A person's own spending, savings and debt lines, resolved from their own saved rows exactly as
 * their Budget page resolves them. Income lines are left out, so none can be shared. `currency` is
 * the person's own: what they type is in it.
 */
export function householdOwnBudgetLines(
  rows: HouseholdBudgetRows,
  asOf: Date,
  currency: string,
): Array<HouseholdOwnBudgetLine> {
  const input = financialPictureInputFromRows(rows);
  const linked = linkedBudgetRowsFor(input, { asOf });
  const keptIn = lineCurrencies(input, currency);
  const month = getUkMonth(asOf);
  const counted = new Map(
    linked.rows.filter((row) => !row.isIncome && !row.notSet).map((row) => [lineKey(row), row]),
  );
  return linked.everyMonth
    .filter((row) => !row.isIncome)
    .map((row) => {
      const line = lineKey(row);
      const running = counted.get(line) ?? null;
      return {
        line,
        name: row.name,
        category: row.category,
        joint: isJointLine(row),
        monthly: running ? round2(budgetRowMonthly(running)) : null,
        ended: budgetLineTiming(row, month) === "ended",
        row: running,
        keptIn: keptIn(row),
      };
    });
}

/** What one member shares: their shared lines, and the accounts they share (E34 C4). */
export interface HouseholdBudgetMember {
  addedBy: "you" | "other";
  /** `original` is set on a line that was converted: what it comes to as its owner keeps it. */
  lines: ReadonlyArray<HouseholdOwnBudgetLine & { original?: OriginalAmount | null }>;
  accounts: ReadonlyArray<RawAccount>;
}

export interface HouseholdBudgetLine {
  addedBy: "you" | "other";
  line: string;
  name: string;
  category: string;
  joint: boolean;
  monthly: number;
  original: OriginalAmount | null;
}

export interface HouseholdBreathingRoom {
  /** To one decimal place, as the personal figure is stored (`monthsOfCoverFor`). */
  months: number;
  moneyToDrawOn: number;
  monthlyEssentials: number;
  /** A joint line or account is in the figure, at its owner's share. */
  countsJointItems: boolean;
  /** A shared debt's minimum payment is an estimate and is what counts. */
  usesEstimatedMinimums: boolean;
}

/** Which kind of item is not among those shared. Never whose. */
export type HouseholdBreathingRoomMissing = "essentials" | "savings" | "both";

export interface HouseholdBudget {
  lines: Array<HouseholdBudgetLine>;
  /** What each category comes to a month, largest first. */
  categories: Array<{ category: string; monthly: number }>;
  totalMonthly: number;
  /** A joint line is in the total, at its owner's share. */
  countsJointLines: boolean;
  breathingRoom: HouseholdBreathingRoom | null;
  breathingRoomMissing: HouseholdBreathingRoomMissing | null;
}

/** The accounts of one member that breathing room draws on, by the personal rule. */
const drawnOn = (snapshot: PortfolioSnapshot) =>
  snapshot.getResolvedAccounts().filter((a) => countsTowardBreathingRoom(a.category));

/**
 * How long the shared savings would cover the shared essential costs. Worked out for each member's
 * shared items by the personal rule and then added, so one member's debt line never stands in for
 * the other's debt account. Neither member's own choices (accounts left out, income kept) are read.
 */
function householdBreathingRoom(
  members: ReadonlyArray<HouseholdBudgetMember>,
): Pick<HouseholdBudget, "breathingRoom" | "breathingRoomMissing"> {
  let moneyToDrawOn = 0;
  let monthlyEssentials = 0;
  let hasEssentials = false;
  let hasSavings = false;
  let countsJointItems = false;
  let usesEstimatedMinimums = false;
  for (const member of members) {
    const rows = member.lines.flatMap((l) => (l.row ? [l.row] : []));
    const snapshot = new PortfolioSnapshot([...member.accounts]);
    const commitments = essentialCommitments(rows, snapshot);
    const accounts = drawnOn(snapshot);
    moneyToDrawOn += accounts.reduce((sum, a) => sum + Math.max(0, a.nominalBalance), 0);
    monthlyEssentials += commitments.total + commitments.essentialSavings;
    hasSavings ||= accounts.length > 0;
    // The personal rule (`hasEssentials` in selectBudgetTotals): savings lines are not essentials.
    hasEssentials ||= rows.some(
      (r) => r.isEssential && r.category !== SAVINGS_CATEGORY && budgetRowMonthly(r) > 0,
    );
    const minimums = new Set(commitments.countedMinimumIds);
    const debtRows = new Set(commitments.debtPaymentRowIds);
    const countedDebtRows = new Set(commitments.countedDebtRowIds);
    usesEstimatedMinimums ||= snapshot
      .toDebtItems()
      .some((d) => d.minimumPaymentEstimated === true && minimums.has(d.id));
    countsJointItems ||=
      // A debt line counts whatever its essential mark, but only when it beats its debts' minimums.
      member.lines.some(
        (l) =>
          l.joint &&
          l.row !== null &&
          (debtRows.has(l.row.id) ? countedDebtRows.has(l.row.id) : l.row.isEssential),
      ) ||
      accounts.some((a) => a.sharePercent < 100) ||
      snapshot.getResolvedAccounts().some((a) => minimums.has(a.id) && a.sharePercent < 100);
  }
  if (!hasEssentials || !hasSavings) {
    return {
      breathingRoom: null,
      breathingRoomMissing: hasEssentials ? "savings" : hasSavings ? "essentials" : "both",
    };
  }
  const money = round2(moneyToDrawOn);
  const essentials = round2(monthlyEssentials);
  return {
    breathingRoom: {
      months: monthsOfCoverFor(money, essentials) ?? 0,
      moneyToDrawOn: money,
      monthlyEssentials: essentials,
      countsJointItems,
      usesEstimatedMinimums,
    },
    breathingRoomMissing: null,
  };
}

/**
 * The currencies the shared budget's figures are read in, from the shared items as their owners
 * keep them. Only what a figure counts: a shared home, or a line that has ended, needs no rate and
 * is never a reason to say that amounts were converted. A line that is not shared is never named.
 */
export function householdBudgetCurrencies(
  members: ReadonlyArray<HouseholdBudgetMember & { currency: string }>,
): Array<string> {
  const lines = members.flatMap((m) =>
    m.lines.flatMap((l) => (l.monthly === null ? [] : l.keptIn)),
  );
  // Whether breathing room can be worked out turns on what is shared, not on any rate.
  const drawsOnAccounts = householdBreathingRoom(members).breathingRoom !== null;
  const accounts = members.flatMap((m) => {
    if (!drawsOnAccounts) {
      return [];
    }
    const snapshot = new PortfolioSnapshot([...m.accounts]);
    const counted = new Set([...drawnOn(snapshot), ...snapshot.toDebtItems()].map((a) => a.id));
    return m.accounts.flatMap((a) =>
      a.id !== undefined && counted.has(a.id) ? [accountCurrency(a, m.currency)] : [],
    );
  });
  return [...new Set([...lines, ...accounts])].sort();
}

/** The household budget over the lines and accounts each member shares, and nothing else. */
export function combineHouseholdBudget(
  members: ReadonlyArray<HouseholdBudgetMember>,
): HouseholdBudget {
  const lines = members.flatMap((member) =>
    member.lines.flatMap((l): Array<HouseholdBudgetLine> =>
      l.monthly === null
        ? []
        : [
            {
              addedBy: member.addedBy,
              line: l.line,
              name: l.name,
              category: l.category,
              joint: l.joint,
              monthly: l.monthly,
              original: l.original ?? null,
            },
          ],
    ),
  );
  const byCategory = new Map<string, number>();
  for (const l of lines) {
    byCategory.set(l.category, (byCategory.get(l.category) ?? 0) + l.monthly);
  }
  return {
    lines,
    categories: [...byCategory]
      .map(([category, monthly]) => ({ category, monthly: round2(monthly) }))
      .sort((a, b) => b.monthly - a.monthly || a.category.localeCompare(b.category, "en-GB")),
    totalMonthly: round2(lines.reduce((sum, l) => sum + l.monthly, 0)),
    countsJointLines: lines.some((l) => l.joint),
    ...householdBreathingRoom(members),
  };
}
