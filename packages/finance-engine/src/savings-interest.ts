/**
 * Savings interest in pounds over the next 12 months, before tax, split into ISA and non-ISA.
 *
 * Replaces a blended "average rate" (owner testing, 18 Nov 2026): one percentage across ISA and
 * non-ISA savings hides that ISA interest is tax-free while other interest may be taxed, which
 * depends on the person's other income (Personal Savings Allowance and the starting rate for
 * savings). Tax on savings interest is not estimated here, so every figure is before tax.
 */
import { formatWorkingPounds, sumWorkingShowsPence } from "./figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";
import { applyAccountShare, isIsaAccount } from "./joint-share.js";
import type { AccountOwnership } from "./joint-share.js";

/**
 * The monthly rate that compounds to the given AER over 12 months: (1 + AER/100)^(1/12) − 1,
 * as a fraction. 0 for a rate of 0 or less, or one that is not a number.
 */
export function monthlyRateFromAer(aerPct: number): number {
  if (!Number.isFinite(aerPct) || aerPct <= 0) {
    return 0;
  }
  return (1 + aerPct / 100) ** (1 / 12) - 1;
}

/**
 * Interest on one account over the next 12 months at its AER, before tax.
 *
 * The stored rate is an AER (annual equivalent rate), which already includes compounding, so the
 * monthly rate is r = (1 + AER/100)^(1/12) − 1: twelve months at r give exactly the AER. The
 * regular monthly saving is added at the end of each month. Interest is the end balance less
 * the starting balance and the 12 payments. A negative balance or saving counts as 0, and a rate
 * that is 0 or less, or not a number, gives 0.
 */
export function interestOverNext12MonthsAtAer(
  balance: number,
  aerPct: number,
  monthly: number,
): number {
  if (!Number.isFinite(aerPct) || aerPct <= 0) {
    return 0;
  }
  const start = Number.isFinite(balance) && balance > 0 ? balance : 0;
  const saving = Number.isFinite(monthly) && monthly > 0 ? monthly : 0;
  const r = monthlyRateFromAer(aerPct);
  let end = start;
  for (let month = 0; month < 12; month++) {
    end = end * (1 + r) + saving;
  }
  return Math.max(0, end - start - 12 * saving);
}

export interface SavingsInterestAccount {
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
  /**
   * The balance already at the user's share (for a joint account, their part of it, as
   * `PortfolioSnapshot` gives it in `nominalBalance`). It is not scaled again here.
   */
  balance: number | string | null | undefined;
  /** AER in percent; null or undefined when not set. */
  interestRate?: number | string | null;
  /**
   * The whole monthly saving into the account, as stored. The user's share of it is applied
   * here from `ownership` and `sharePercent`, so it is on the same basis as `balance`.
   */
  monthlyContribution?: number | string | null;
  ownership?: AccountOwnership | string | null;
  sharePercent?: number | string | null;
}

export interface SavingsInterestEstimate {
  /** Interest from all counted accounts over 12 months, before tax, in pounds. */
  total: number;
  /** The part from ISAs (tax-free). */
  isa: number;
  /** The part from savings outside an ISA (before tax). */
  outsideIsa: number;
  /** Savings accounts with a rate that were counted. */
  accountsCounted: number;
  /** Savings accounts left out because no rate is set: never counted as 0%. */
  accountsWithoutRate: number;
  /** Explained-figure working built from the same per-account interest run. */
  working: FigureWorking;
}

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Cash savings only: an Investment's return is not interest and can go down as well as up. */
const isCashSavings = (account: SavingsInterestAccount): boolean => account.type === "Saving";

/**
 * Interest over the next 12 months across the cash savings accounts that store a rate,
 * at each account's AER with its regular monthly saving (the same basis as each
 * account's own "interest over 12 months"). Null when no cash savings account has a rate. With
 * `ukRules: false` (outside the UK) no part of it is called tax-free, whatever the account's kind.
 */
export function estimateSavingsInterestNext12Months(
  accounts: ReadonlyArray<SavingsInterestAccount>,
  { ukRules = true }: { ukRules?: boolean } = {},
): SavingsInterestEstimate | null {
  let isa = 0;
  let outsideIsa = 0;
  let accountsCounted = 0;
  let accountsWithoutRate = 0;
  const parts: Array<FigureWorkingPart> = [];
  const partIsIsa: Array<boolean> = [];
  let singleAccount: {
    name: string;
    balance: number;
    rate: number;
    monthly: number;
    interest: number;
  } | null = null;

  for (let i = 0; i < accounts.length; i += 1) {
    const account = accounts[i];
    if (!account || !isCashSavings(account)) {
      continue;
    }
    const rate = toNumber(account.interestRate);
    if (rate === null) {
      accountsWithoutRate += 1;
      continue;
    }
    const balance = toNumber(account.balance) ?? 0;
    const monthlyAtShare = applyAccountShare(toNumber(account.monthlyContribution) ?? 0, account);
    const interest = interestOverNext12MonthsAtAer(balance, rate, monthlyAtShare);
    accountsCounted += 1;
    const name = account.name || "Savings account";
    parts.push({ labelKey: `acc_${i}`, label: name, sign: "+", amount: interest });
    partIsIsa.push(isIsaAccount(account));
    if (accountsCounted === 1) {
      singleAccount = { name, balance, rate, monthly: monthlyAtShare, interest };
    }
    if (isIsaAccount(account)) {
      isa += interest;
    } else {
      outsideIsa += interest;
    }
  }
  if (accountsCounted === 0) {
    return null;
  }

  const total = isa + outsideIsa;
  const taxNotes: Array<string> = [
    "Assumes each rate stays the same and monthly savings go in at the end of the month.",
  ];
  if (!ukRules) {
    taxNotes.push("Figures are before any tax.");
  } else if (isa > 0 && outsideIsa > 0) {
    // The split uses the parts exactly as the working shows them (pence when it is in pence), so
    // it reads the same amounts as the lines above it.
    const showPence = sumWorkingShowsPence(parts, total);
    const factor = showPence ? 100 : 1;
    let isaShown = 0;
    let otherShown = 0;
    parts.forEach((part, index) => {
      const shown = Math.round(part.amount * factor);
      if (partIsIsa[index]) {
        isaShown += shown;
      } else {
        otherShown += shown;
      }
    });
    taxNotes.push(
      `${formatWorkingPounds(isaShown / factor, { showPence })} is tax-free ISA interest and ${formatWorkingPounds(otherShown / factor, { showPence })} is outside an ISA before tax.`,
    );
  } else if (isa > 0) {
    taxNotes.push("Interest in an ISA is tax-free.");
  } else {
    taxNotes.push(
      "Figures are before tax; whether you pay tax on interest depends on your other income.",
    );
  }
  if (accountsWithoutRate > 0) {
    taxNotes.push("Accounts without an interest rate are not counted.");
  }

  const working: FigureWorking =
    accountsCounted === 1 && singleAccount
      ? {
          kind: "formula",
          figureLabel: "interest earned over the next year",
          sentence: `${singleAccount.rate}% AER on ${formatWorkingPounds(singleAccount.balance)} in ${singleAccount.name}${singleAccount.monthly > 0 ? ` with ${formatWorkingPounds(singleAccount.monthly)} a month` : ""} = ${formatWorkingPounds(total)} over 12 months.`,
          // Facts, not a sum: interest is worked out month by month, so no signs are written.
          lines: [
            { label: singleAccount.name, amount: formatWorkingPounds(singleAccount.balance) },
            ...(singleAccount.monthly > 0
              ? [
                  {
                    label: "Paid in each month",
                    amount: formatWorkingPounds(singleAccount.monthly),
                  },
                ]
              : []),
            { label: "Interest rate (AER)", amount: `${singleAccount.rate}%` },
          ],
          result: { label: "Interest over 12 months", amount: formatWorkingPounds(total) },
          total,
          notes: taxNotes,
        }
      : {
          kind: "sum",
          figureLabel: "interest earned over the next year",
          parts,
          total,
          resultLabel: "over the next 12 months",
          notes: taxNotes,
        };

  return { total, isa, outsideIsa, accountsCounted, accountsWithoutRate, working };
}

interface MonthlySavingWithWorking {
  total: number | null;
  working: FigureWorking | null;
}

/**
 * The user's share of what goes into these accounts each month together with a working built
 * from the same loop. Null total/working when no account stores a monthly saving.
 */
export function totalMonthlySavingWithWorking(
  accounts: ReadonlyArray<SavingsInterestAccount & { id?: string | null }>,
): MonthlySavingWithWorking {
  let total = 0;
  let stored = 0;
  let omitted = 0;
  let hasJoint = false;
  const parts: Array<FigureWorkingPart> = [];
  for (let i = 0; i < accounts.length; i += 1) {
    const account = accounts[i];
    if (!account) {
      continue;
    }
    const monthly = toNumber(account.monthlyContribution);
    if (monthly === null) {
      omitted += 1;
      continue;
    }
    stored += 1;
    const share = applyAccountShare(monthly, account);
    total += share;
    parts.push({
      labelKey: account.id ?? `acc_${i}`,
      label: account.name || "Savings account",
      sign: "+",
      amount: share,
    });
    if (account.ownership === "joint") {
      hasJoint = true;
    }
  }
  if (stored === 0) {
    return { total: null, working: null };
  }
  const notes: Array<string> = [];
  if (hasJoint) {
    notes.push("Joint accounts count your share only.");
  }
  if (omitted > 0) {
    notes.push("Accounts with no monthly saving set are not counted.");
  }
  return {
    total,
    working: {
      kind: "sum",
      figureLabel: "saved each month",
      parts,
      total,
      resultLabel: "saved each month",
      notes: notes.length > 0 ? notes : undefined,
    },
  };
}

/**
 * The user's share of what goes into these accounts each month: each stored monthly saving
 * scaled by the account's share (a joint account counts at the user's part, a sole one in full).
 * Null when no account stores a monthly saving, so "not set" is never shown as £0.
 */
export function totalMonthlySavingAtShare(
  accounts: ReadonlyArray<SavingsInterestAccount>,
): number | null {
  return totalMonthlySavingWithWorking(accounts).total;
}

/**
 * Rate weighted by balance over the accounts that store one (a simple mean when those balances
 * are all 0), or null when none does. Used only to seed a what-if forecast, never as a headline.
 */
export function balanceWeightedRate(
  accounts: ReadonlyArray<SavingsInterestAccount>,
): number | null {
  const rated = accounts.flatMap((a) => {
    const rate = toNumber(a.interestRate);
    return rate !== null ? [{ rate, balance: Math.max(0, toNumber(a.balance) ?? 0) }] : [];
  });
  if (rated.length === 0) {
    return null;
  }
  const totalBalance = rated.reduce((sum, a) => sum + a.balance, 0);
  if (totalBalance > 0) {
    return rated.reduce((sum, a) => sum + a.balance * a.rate, 0) / totalBalance;
  }
  return rated.reduce((sum, a) => sum + a.rate, 0) / rated.length;
}
