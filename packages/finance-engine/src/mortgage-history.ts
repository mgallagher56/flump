import {
  accountCategory,
  categorizeAccountType,
  countsTowardBreathingRoom,
} from "./account-category.js";
import { isBuyToLetAccount } from "./buy-to-let.js";
import { calculateCheckInBalance, monthsBetween, toSnapshotRows } from "./check-in.js";
import type { AccountDetailInput, CheckInMonth } from "./check-in.js";
import { formatWorkingPounds } from "./figure-working.js";
import type { FigureWorking } from "./figure-working.js";
import { estimateHomeEquity } from "./home-equity.js";
import {
  applyAccountShare,
  resolveAccountOwnership,
  resolveAccountSharePercent,
} from "./joint-share.js";
import type { AccountShareInput } from "./joint-share.js";
import type { RepaymentType } from "./mortgage-page.js";

/**
 * A mortgage's recorded history on the Mortgage page (E30 v2 V3). Pure read-time selectors over
 * the monthly balances (`account_details`): nothing is stored and nothing is recalibrated (D5,
 * D10). Three views, each from the mortgage's first recorded month to the current month:
 *
 * - **Against the schedule.** Each recorded month-end balance beside the balance the schedule
 *   gives, starting from the first recorded month and stepping one month at a time with today's
 *   saved rate and monthly payment (`calculateCheckInBalance`, the check-in's amortisation step).
 *   An interest-only schedule is flat. With no saved rate or payment there is no schedule: the
 *   missing figures are named instead, as the check-in never guesses.
 * - **Equity.** The linked Property account's value less the mortgage balance, at the user's share
 *   (`estimateHomeEquity`, as net worth and the page's "Your equity" count them). Each part is in
 *   whole pounds, as the page shows it, and equity is the rounded property value less the rounded
 *   balance, so the parts and the total always agree on screen.
 * - **Savings against the mortgage.** Current, savings and investment balances
 *   (`countsTowardBreathingRoom`, each at least 0, at the user's share) beside the mortgage balance
 *   at the user's share, with the first month savings reached it. A fact, never a suggestion. The
 *   crossover counts only a month where the mortgage and every savings account counted have a
 *   recorded value; the first month reached on any figures is given beside it.
 *
 * The schedule is the whole loan, as the page's balance is (E34); equity and savings are at the
 * user's share, as net worth and "Your equity" are. `mortgageSharePercent` says when the two differ.
 *
 * A month with no row carries the last recorded value forward, flagged `carried`; in the current
 * month an account with no row shows its saved balance instead, flagged `saved`, as the history
 * page does (D22). Wording is the caller's job.
 */

/** Where a month's figure came from. */
export type MortgageHistorySource = "recorded" | "carried" | "saved";

/** The account fields these selectors read. */
export interface MortgageHistoryAccount {
  id?: string | null;
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
  /** The saved current balance (D22). Debts may be stored negative. */
  balance?: number | string | null;
  ownership?: string | null;
  sharePercent?: number | string | null;
  /** Mortgage accounts: the Property account the mortgage is on. */
  linkedAccountId?: string | null;
  repaymentType?: RepaymentType | null;
  /** The months before its first recorded balance count that balance (`RawAccount.heldBefore`). */
  heldBefore?: boolean | null;
  interestRate?: unknown;
  monthlyContribution?: unknown;
}

export interface MortgageHistoryInput {
  accounts: ReadonlyArray<MortgageHistoryAccount>;
  details: ReadonlyArray<AccountDetailInput>;
  /** The mortgage shown on the page. */
  mortgageId: string | null | undefined;
  /** The current Europe/London month, "YYYY-MM". */
  currentMonth: CheckInMonth;
}

/** The schedule's starting point and the saved figures it uses. */
export type MortgageScheduleBasis =
  | {
      kind: "repayment";
      baseMonth: CheckInMonth;
      baseValue: number;
      interestRate: number;
      monthlyPayment: number;
    }
  | { kind: "interest-only"; baseMonth: CheckInMonth; baseValue: number };

/** A saved figure the schedule needs and does not have. */
export type MortgageScheduleMissing = "rate" | "payment";

export interface MortgageScheduleRow {
  month: CheckInMonth;
  /** The whole loan owed, as a positive amount. */
  balance: number;
  balanceSource: MortgageHistorySource;
  /** The schedule's balance for the month, or null with no schedule. */
  schedule: number | null;
  /** Recorded balance less the schedule's, on recorded months with a schedule only. */
  difference: number | null;
}

export interface MortgageEquityRow {
  month: CheckInMonth;
  /** The property's value at the user's share, in whole pounds. */
  propertyValue: number;
  propertySource: MortgageHistorySource;
  /** The amount owed at the user's share, in whole pounds. */
  balance: number;
  balanceSource: MortgageHistorySource;
  /** Property value less balance; negative when more is owed than the share is worth. */
  equity: number;
}

export interface MortgageSavingsRow {
  month: CheckInMonth;
  /** Current, savings and investment balances at the user's share, each at least 0. */
  savings: number;
  /**
   * True when any account counted is carried, saved or has no value yet this month: not every
   * savings balance was recorded.
   */
  savingsCarried: boolean;
  /** The amount owed at the user's share. */
  balance: number;
  balanceSource: MortgageHistorySource;
  /** Savings at or above the balance. */
  atOrAbove: boolean;
  /** The mortgage and every savings account counted have a recorded value this month. */
  allRecorded: boolean;
}

export interface MortgageHistory {
  firstMonth: CheckInMonth;
  /** Months with a recorded balance for the mortgage (2 or more, or the selector returns null). */
  recordedMonths: number;
  /**
   * The user's share of a joint mortgage, else null. When set, the schedule shows the whole loan
   * and equity and savings show this share of it.
   */
  mortgageSharePercent: number | null;
  reconciliation: {
    schedule: MortgageScheduleBasis | null;
    /** Empty when there is a schedule. */
    missing: Array<MortgageScheduleMissing>;
    rows: Array<MortgageScheduleRow>;
    /** The latest recorded month with a difference, or null with no schedule. */
    latest: MortgageScheduleRow | null;
    working: FigureWorking | null;
  };
  /** Null when the mortgage is linked to no Property account with a value. */
  equity: {
    rows: Array<MortgageEquityRow>;
    latest: MortgageEquityRow;
    working: FigureWorking;
    /** Either account is joint, so figures are at the user's share. */
    joint: boolean;
  } | null;
  /** Null when no current, savings or investment account has a value. */
  savings: {
    rows: Array<MortgageSavingsRow>;
    latest: MortgageSavingsRow;
    /**
     * The first month savings were at or above the balance with every figure recorded that month
     * (`allRecorded`), or null when none was.
     */
    crossover: MortgageSavingsRow | null;
    /** The first month savings were at or above the balance on any figures, or null. */
    firstReached: MortgageSavingsRow | null;
    working: FigureWorking;
    /** Any account counted is joint, so figures are at the user's share. */
    joint: boolean;
  } | null;
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const round2 = (n: number): number => Math.round(n * 100) / 100;

function monthIndex(month: CheckInMonth): number | null {
  const m = MONTH_RE.exec(month);
  return m ? Number(m[1]) * 12 + (Number(m[2]) - 1) : null;
}

function indexMonth(index: number): CheckInMonth {
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** "November 2026". */
export function mortgageHistoryMonthName(month: CheckInMonth): string {
  const index = monthIndex(month);
  if (index === null) {
    return month;
  }
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Math.floor(index / 12), index % 12, 1)));
}

const toNumber = (value: unknown): number | null => {
  // Number(undefined) is NaN, so a missing value is null too.
  if (value === null || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const idOf = (a: MortgageHistoryAccount): string => String(a.id).toLowerCase();

/** The account as the joint-share rules read it (its fields are the ones they take). */
const shareInput = (a: MortgageHistoryAccount): AccountShareInput => a;

const isJoint = (a: MortgageHistoryAccount): boolean =>
  resolveAccountOwnership(shareInput(a)) === "joint";

/** Each account's recorded values by month index; for one account and month the last row wins. */
function recordedByAccount(
  details: ReadonlyArray<AccountDetailInput>,
): Map<string, Map<number, number>> {
  const out = new Map<string, Map<number, number>>();
  for (const r of toSnapshotRows(details)) {
    const value = toNumber(r.value);
    const month = Number(r.month);
    const year = Number(r.year);
    if (value === null || !Number.isInteger(year) || !Number.isInteger(month)) {
      continue;
    }
    if (month < 1 || month > 12) {
      continue;
    }
    const byMonth = out.get(r.accountId) ?? new Map<number, number>();
    byMonth.set(year * 12 + (month - 1), value);
    out.set(r.accountId, byMonth);
  }
  return out;
}

interface MonthValue {
  value: number;
  source: MortgageHistorySource;
}

/**
 * One account's value in each month from `first` to `end`: recorded, else (in `current`) the saved
 * balance, else the last recorded value carried forward. A month before anything is known is null.
 * A recorded value before `first` carries into it. With `heldBefore`, the months before the first
 * recorded value count that value, as net worth does, so adding savings the person already had is
 * not a jump in the savings line.
 */
function valuesByMonth(
  recorded: ReadonlyMap<number, number> | undefined,
  savedBalance: number | null,
  first: number,
  end: number,
  current: number,
  heldBefore = false,
): Array<MonthValue | null> {
  let known: number | null = null;
  let knownAt = Number.NEGATIVE_INFINITY;
  for (const [idx, value] of recorded ?? []) {
    if (idx < first && idx > knownAt) {
      known = value;
      knownAt = idx;
    }
  }
  if (known === null && heldBefore) {
    const earliest = Math.min(...(recorded?.keys() ?? []));
    known = recorded?.get(earliest) ?? savedBalance;
  }
  const out: Array<MonthValue | null> = [];
  for (let idx = first; idx <= end; idx++) {
    const value = recorded?.get(idx);
    if (value !== undefined) {
      known = value;
      out.push({ value, source: "recorded" });
    } else if (idx === current && savedBalance !== null) {
      out.push({ value: savedBalance, source: "saved" });
    } else {
      out.push(known === null ? null : { value: known, source: "carried" });
    }
  }
  return out;
}

/**
 * Interest-only as the page reads the repayment type: the saved type, else interest-only for buy
 * to let and repayment for a home.
 */
function isInterestOnly(mortgage: MortgageHistoryAccount): boolean {
  if (mortgage.repaymentType === "interest-only" || mortgage.repaymentType === "repayment") {
    return mortgage.repaymentType === "interest-only";
  }
  return isBuyToLetAccount(mortgage);
}

function scheduleWorking(latest: MortgageScheduleRow, basis: MortgageScheduleBasis): FigureWorking {
  const monthName = mortgageHistoryMonthName(latest.month);
  const baseName = mortgageHistoryMonthName(basis.baseMonth);
  const base = formatWorkingPounds(basis.baseValue);
  const scheduleName = basis.kind === "repayment" ? "repayment schedule" : "interest-only schedule";
  const notes =
    basis.kind === "repayment"
      ? [
          `The repayment schedule starts from the ${base} recorded in ${baseName}.`,
          `Each month adds interest at today's saved rate of ${basis.interestRate}% a year, then takes off today's saved payment of ${formatWorkingPounds(basis.monthlyPayment, { showPence: !Number.isInteger(basis.monthlyPayment) })}.`,
        ]
      : [`The interest-only schedule stays at the ${base} recorded in ${baseName}.`];
  return {
    kind: "sum",
    figureLabel: `difference from the ${scheduleName}`,
    parts: [
      {
        labelKey: "recorded",
        label: `Recorded balance in ${monthName}`,
        sign: "+",
        amount: latest.balance,
      },
      {
        labelKey: "schedule",
        label: `${basis.kind === "repayment" ? "Repayment" : "Interest-only"} schedule in ${monthName}`,
        sign: "-",
        amount: latest.schedule ?? 0,
      },
    ],
    total: latest.difference ?? 0,
    signDisplay: "always",
    notes,
  };
}

const CARRIED_NOTE = "A month with no recorded balance uses the last one recorded before it.";
const SHARE_NOTE = "Joint accounts count at your share, as in net worth.";

function carriedNote(sources: ReadonlyArray<MortgageHistorySource>): Array<string> {
  if (sources.includes("saved")) {
    return ["This month uses saved balances where none is recorded yet."];
  }
  return sources.includes("carried") ? [CARRIED_NOTE] : [];
}

/**
 * The mortgage's recorded history, or null when the mortgage is not found or has fewer than two
 * recorded months. See the module comment for the three views.
 */
export function selectMortgageHistory(input: MortgageHistoryInput): MortgageHistory | null {
  const current = monthIndex(input.currentMonth);
  if (!input.mortgageId || current === null) {
    return null;
  }
  const mortgageId = String(input.mortgageId).toLowerCase();
  const accounts = input.accounts.filter((a) => !!a.id);
  const mortgage = accounts.find(
    (a) => idOf(a) === mortgageId && categorizeAccountType(a.type) === "mortgages",
  );
  if (!mortgage) {
    return null;
  }
  const recorded = recordedByAccount(input.details);
  const mortgageRows = recorded.get(mortgageId);
  if (!mortgageRows || mortgageRows.size < 2) {
    return null;
  }
  const first = Math.min(...mortgageRows.keys());
  const end = Math.max(current, ...mortgageRows.keys());
  const months: Array<CheckInMonth> = [];
  for (let idx = first; idx <= end; idx++) {
    months.push(indexMonth(idx));
  }
  const firstMonth = indexMonth(first);

  // The whole loan, as the page shows it. The first month is always recorded, so every month has a
  // value.
  const owed = valuesByMonth(mortgageRows, toNumber(mortgage.balance), first, end, current).map(
    (v) => ({ value: Math.abs(v?.value ?? 0), source: v?.source ?? "carried" }),
  );

  // Against the schedule.
  const baseValue = owed[0]?.value ?? 0;
  // A rate or payment not above 0 is not saved (the page reads them so).
  const rate = toNumber(mortgage.interestRate) ?? 0;
  const payment = toNumber(mortgage.monthlyContribution) ?? 0;
  const missing: Array<MortgageScheduleMissing> = [];
  let schedule: MortgageScheduleBasis | null = null;
  if (isInterestOnly(mortgage)) {
    schedule = { kind: "interest-only", baseMonth: firstMonth, baseValue };
  } else {
    if (rate <= 0) {
      missing.push("rate");
    }
    if (payment <= 0) {
      missing.push("payment");
    }
    if (missing.length === 0) {
      schedule = {
        kind: "repayment",
        baseMonth: firstMonth,
        baseValue,
        interestRate: rate,
        monthlyPayment: payment,
      };
    }
  }
  const scheduleAt = (month: CheckInMonth): number | null => {
    if (!schedule) {
      return null;
    }
    if (schedule.kind === "interest-only" || monthsBetween(firstMonth, month) < 1) {
      return baseValue;
    }
    return (
      calculateCheckInBalance({
        type: "Mortgage",
        interestRate: schedule.interestRate,
        monthlyPayment: schedule.monthlyPayment,
        base: { value: baseValue, month: firstMonth },
        month,
      })?.value ?? null
    );
  };
  const scheduleRows: Array<MortgageScheduleRow> = months.map((month, i) => {
    const o = owed[i] ?? { value: 0, source: "carried" as const };
    const planned = scheduleAt(month);
    return {
      month,
      balance: o.value,
      balanceSource: o.source,
      schedule: planned,
      difference: planned !== null && o.source === "recorded" ? round2(o.value - planned) : null,
    };
  });
  const latestDifference = scheduleRows.filter((r) => r.difference !== null).at(-1) ?? null;

  // The mortgage balance at the user's share, for equity and savings.
  const mortgageShare = shareInput(mortgage);
  const owedShare = owed.map((o) => ({
    value: round2(Math.abs(applyAccountShare(o.value, mortgageShare))),
    source: o.source,
  }));

  // Equity: only a Property account the mortgage is linked to.
  const linkedId = String(mortgage.linkedAccountId ?? "").toLowerCase();
  const property = linkedId
    ? accounts.find((a) => idOf(a) === linkedId && categorizeAccountType(a.type) === "property")
    : undefined;
  let equity: MortgageHistory["equity"] = null;
  if (property) {
    const propertyValues = valuesByMonth(
      recorded.get(linkedId),
      toNumber(property.balance),
      first,
      end,
      current,
    );
    const homeSharePercent = resolveAccountSharePercent(shareInput(property));
    const mortgageSharePercent = resolveAccountSharePercent(mortgageShare);
    const rows: Array<MortgageEquityRow> = [];
    months.forEach((month, i) => {
      const p = propertyValues[i];
      const o = owed[i];
      if (!p || !o) {
        return;
      }
      // Each share in whole pounds first, then the difference, so the parts add up on screen.
      const propertyValue = Math.round((p.value * homeSharePercent) / 100);
      const balance = Math.round((o.value * mortgageSharePercent) / 100);
      const result = estimateHomeEquity({ homeValue: propertyValue, mortgageBalance: balance });
      if (!result) {
        return;
      }
      rows.push({
        month,
        propertyValue,
        propertySource: p.source,
        balance,
        balanceSource: o.source,
        equity: result.yours,
      });
    });
    const latest = rows.at(-1);
    if (latest) {
      const joint = isJoint(property) || isJoint(mortgage);
      const monthName = mortgageHistoryMonthName(latest.month);
      const notes = [
        ...carriedNote([latest.propertySource, latest.balanceSource]),
        ...(joint ? [SHARE_NOTE] : []),
      ];
      equity = {
        rows,
        latest,
        joint,
        working: {
          kind: "sum",
          figureLabel: "equity",
          parts: [
            {
              labelKey: "property",
              label: `Property value in ${monthName}`,
              sign: "+",
              amount: latest.propertyValue,
            },
            {
              labelKey: "mortgage",
              label: `Mortgage balance in ${monthName}`,
              sign: "-",
              amount: latest.balance,
            },
          ],
          total: latest.equity,
          notes: notes.length > 0 ? notes : undefined,
        },
      };
    }
  }

  // Savings against the mortgage.
  const savers = accounts.filter((a) => countsTowardBreathingRoom(accountCategory(a)));
  const saverValues = savers.map((a) => ({
    account: a,
    values: valuesByMonth(
      recorded.get(idOf(a)),
      toNumber(a.balance),
      first,
      end,
      current,
      a.heldBefore === true,
    ),
  }));
  // An account counts once it has a value in any month shown; before its first value it adds
  // nothing, and that month is not all recorded.
  const counted = saverValues.filter((s) => s.values.some((v) => v !== null));
  let savings: MortgageHistory["savings"] = null;
  if (counted.length > 0) {
    const savingsRowAt = (month: CheckInMonth, i: number): MortgageSavingsRow => {
      let total = 0;
      let carried = false;
      for (const s of counted) {
        const v = s.values[i];
        if (v?.source !== "recorded") {
          carried = true;
        }
        if (v) {
          total += Math.max(0, applyAccountShare(v.value, shareInput(s.account)));
        }
      }
      const o = owedShare[i] ?? { value: 0, source: "carried" as const };
      const savingsTotal = round2(total);
      return {
        month,
        savings: savingsTotal,
        savingsCarried: carried,
        balance: o.value,
        balanceSource: o.source,
        atOrAbove: savingsTotal >= o.value,
        allRecorded: !carried && o.source === "recorded",
      };
    };
    const rows = months.map(savingsRowAt);
    const latest = savingsRowAt(indexMonth(end), months.length - 1);
    const joint = savers.some(isJoint) || isJoint(mortgage);
    const monthName = mortgageHistoryMonthName(latest.month);
    const latestSources = saverValues.flatMap((s) => {
      const v = s.values.at(-1);
      return v ? [v.source] : [];
    });
    const notes = [
      "Current, savings and investment accounts count. Pensions do not.",
      ...carriedNote([...latestSources, latest.balanceSource]),
      ...(joint ? [SHARE_NOTE] : []),
    ];
    const categories = (["cash", "savings", "investments"] as const).filter((category) =>
      savers.some((a) => accountCategory(a) === category),
    );
    savings = {
      rows,
      latest,
      crossover: rows.find((r) => r.atOrAbove && r.allRecorded) ?? null,
      firstReached: rows.find((r) => r.atOrAbove) ?? null,
      joint,
      working: {
        kind: "sum",
        figureLabel: `savings in ${monthName}`,
        parts: categories.map((category) => ({
          labelKey: category,
          label: CATEGORY_LABELS[category],
          sign: "+" as const,
          amount: round2(
            saverValues.reduce((sum, s) => {
              const v = s.values.at(-1);
              return accountCategory(s.account) === category && v
                ? sum + Math.max(0, applyAccountShare(v.value, shareInput(s.account)))
                : sum;
            }, 0),
          ),
        })),
        total: latest.savings,
        notes,
      },
    };
  }

  return {
    firstMonth,
    recordedMonths: mortgageRows.size,
    mortgageSharePercent: isJoint(mortgage) ? resolveAccountSharePercent(mortgageShare) : null,
    reconciliation: {
      schedule,
      missing,
      rows: scheduleRows,
      latest: latestDifference,
      working: latestDifference && schedule ? scheduleWorking(latestDifference, schedule) : null,
    },
    equity,
    savings,
  };
}

const CATEGORY_LABELS = {
  cash: "Current accounts",
  savings: "Savings accounts",
  investments: "Investments",
} as const;
