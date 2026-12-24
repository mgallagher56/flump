import { accountCategory } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import type { CheckInAccountInput } from "./check-in.js";
import { applyAccountShare } from "./joint-share.js";
import { amortiseOneMonth } from "./mortgage.js";
import { monthlyRateFromAer } from "./savings-interest.js";

const GROWING: ReadonlySet<AccountCategory> = new Set(["savings", "investments", "pensions"]);
const AMORTISING: ReadonlySet<AccountCategory> = new Set(["debt", "mortgages"]);

const toNumber = (value: unknown): number | null => {
  // `Number` reads null and "" as 0, so they are "not set" here; undefined gives NaN below.
  if (value === null || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

type Step = "grow" | "amortise" | "flat";

export interface Projected {
  value: number;
  isLiability: boolean;
  step: Step;
  /** Monthly growth as a fraction (grow) or the yearly rate in percent (amortise). */
  rate: number;
  /** The monthly amount at the user's share. */
  monthly: number;
}

export interface AccountTerms {
  category: AccountCategory;
  rate: number | null;
  monthly: number;
}

/** An account the series holds is always in `accounts`; this stands in for none, and is flat. */
export const NO_TERMS: AccountTerms = { category: "other", rate: null, monthly: 0 };

export function termsFor(account: CheckInAccountInput): AccountTerms {
  return {
    category: accountCategory(account),
    rate: toNumber(account.interestRate),
    monthly: applyAccountShare(toNumber(account.monthlyContribution) ?? 0, {
      type: account.type,
      name: account.name,
      ownership: account.ownership,
      sharePercent: account.sharePercent,
    }),
  };
}

export function startProjection(
  value: number,
  isLiability: boolean,
  terms: AccountTerms,
): Projected {
  const flat: Projected = { value, isLiability, step: "flat", rate: 0, monthly: 0 };
  const { category, rate, monthly } = terms;
  if (isLiability) {
    // As `calculateCheckInBalance`: both a rate (0 or more) and a payment above 0, or no guess.
    return AMORTISING.has(category) && rate !== null && rate >= 0 && monthly > 0
      ? { value, isLiability, step: "amortise", rate, monthly }
      : flat;
  }
  const growth = monthlyRateFromAer(rate ?? 0);
  const saving = Math.max(0, monthly);
  return GROWING.has(category) && value >= 0 && (growth > 0 || saving > 0)
    ? { value, isLiability, step: "grow", rate: growth, monthly: saving }
    : flat;
}

export function stepMonth(p: Projected): void {
  if (p.step === "grow") {
    p.value = p.value * (1 + p.rate) + p.monthly;
  } else if (p.step === "amortise") {
    p.value = amortiseOneMonth(p.value, p.rate / 100 / 12, p.monthly).balanceGbp;
  }
}
