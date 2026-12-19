import {
  anonymousAccountType,
  BUILT_IN_BUDGET_CATEGORY_LABELS,
  createBudgetCategoryAnonymiser,
  createBudgetEntryAnonymiser,
} from "../anonymise.js";
import { isBuyToLetAccount } from "../buy-to-let.js";
import type { FinancialPicture } from "../picture/build.js";
import type { Figure } from "../picture/figure.js";
import type { MissingKey } from "../picture/input.js";
import { selectBudgetByCategory } from "../picture/selectors/budget-by-category.js";
import { budgetRowMonthly, SAVINGS_CATEGORY } from "../picture/selectors/budget-totals.js";
import type { RawAccount } from "../portfolio.js";
import type { NetWorthPoint } from "../snapshots.js";
import { selectAccountDeltas } from "../snapshots.js";
import type { AskQuestionId } from "./questions.js";

/**
 * The figures one preset question may talk about (in-app AI questions design, "Figure pack").
 * Built on the server from the saved financial picture, never from what a browser sends.
 *
 * Each slot carries two values. `value` is what the person sees: Flump's own exact figure, or
 * their own name for a budget line. `sent` is what the model sees: amounts rounded (to £10 for
 * monthly lines, £100 for balances), labels replaced by Flump's neutral ones ("Bills 2"), so no
 * typed text and no exact balance leaves Flump. The model writes sentences that point at slot ids;
 * Flump fills in `value`, so a figure the model makes up has nowhere to go.
 */

export type AskSlotKind = "money" | "percent" | "months" | "label";

export interface AskSlot {
  id: string;
  kind: AskSlotKind;
  value: number | string;
  sent: number | string;
}

/** A missing fact this pack cannot be built without; `checkInHistory` is two recorded months. */
export type AskMissing = MissingKey | "checkInHistory" | "fixedRateEnd";

export type AskFigurePack =
  | {
      status: "ready";
      questionId: AskQuestionId;
      slots: Array<AskSlot>;
      /** Yes or no facts the model may use to choose its wording ("short", "rose"). */
      flags: Record<string, boolean>;
    }
  | {
      status: "missing";
      questionId: AskQuestionId;
      missing: Array<AskMissing>;
      /** The refusal line to show instead (rates not published), when the figure gives one. */
      notice?: string;
    };

/** The parts of the financial picture the packs read. */
export type AskPicture = Pick<
  FinancialPicture,
  "budget" | "budgetRows" | "estimatedTaxDue" | "loanToValue" | "fixedRateEnds" | "takeHome"
>;

export interface AskPackSources {
  picture: AskPicture;
  /** The saved accounts, to tell the home's mortgages from buy-to-let ones. */
  accounts: ReadonlyArray<Pick<RawAccount, "id" | "name" | "accountSubtype">>;
  /** The saved net worth series to this month (`selectSavedNetWorthSeries`), for the home pack. */
  netWorthSeries?: ReadonlyArray<NetWorthPoint>;
  /** Stored account type by account id, for the home pack's groups. */
  accountTypes?: ReadonlyMap<string, string>;
}

/** Monthly amounts are sent to the nearest £10, balances and yearly amounts to the nearest £100. */
export const MONTHLY_ROUNDING = 10;
export const BALANCE_ROUNDING = 100;

/** Up to this many budget categories and not-Essential lines go in the budget pack. */
export const BUDGET_PACK_CATEGORIES = 8;
export const BUDGET_PACK_LINES = 6;
/** Up to this many account types go in the home pack's split of the change. */
export const HOME_PACK_GROUPS = 4;

function roundTo(amount: number, step: number): number {
  // `+ 0` turns -0 into 0, so a small negative amount is sent as 0, not "-0".
  return Math.round(amount / step) * step + 0;
}

function money(id: string, amount: number, step: number): AskSlot {
  return { id, kind: "money", value: amount, sent: roundTo(amount, step) };
}

function label(id: string, value: string, sent: string = value): AskSlot {
  return { id, kind: "label", value, sent };
}

function missing(
  questionId: AskQuestionId,
  keys: Array<AskMissing>,
  notice?: string,
): AskFigurePack {
  return notice
    ? { status: "missing", questionId, missing: keys, notice }
    : { status: "missing", questionId, missing: keys };
}

function fromUnknown<T>(
  questionId: AskQuestionId,
  figure: Extract<Figure<T>, { status: "unknown" }>,
): AskFigurePack {
  return missing(questionId, figure.missing, figure.notice);
}

const TAX_REGION_LABELS = {
  ENGLAND_NI_WALES: "England, Wales and Northern Ireland",
  SCOTLAND: "Scotland",
} as const;

/** The display label of a budget category: a built-in one's fixed label, else as the person typed it. */
function categoryDisplay(category: string): string {
  return BUILT_IN_BUDGET_CATEGORY_LABELS[category.trim().toLowerCase()] ?? category;
}

function buildBudgetPack(picture: AskPicture): AskFigurePack {
  const questionId = "budget-look-over" as const;
  if (picture.budget.status !== "known") {
    return fromUnknown(questionId, picture.budget);
  }
  const totals = picture.budget.value;
  if (!totals.hasIncome) {
    return missing(questionId, ["budgetIncome"]);
  }
  const short = totals.surplus < 0;
  const slots: Array<AskSlot> = [
    money("income", totals.income, MONTHLY_ROUNDING),
    money("going_out", totals.outgoings, MONTHLY_ROUNDING),
    money("essentials", totals.essentials, MONTHLY_ROUNDING),
    money("not_essential", totals.discretionary, MONTHLY_ROUNDING),
    money("savings", totals.savings, MONTHLY_ROUNDING),
    money("debt_payments", totals.debtPayments, MONTHLY_ROUNDING),
    // One slot for the gap either way, always positive: "short" says which way it goes.
    money(short ? "short_by" : "left_over", Math.abs(totals.surplus), MONTHLY_ROUNDING),
  ];

  const categoryLabel = createBudgetCategoryAnonymiser();
  selectBudgetByCategory(picture.budgetRows)
    .slice(0, BUDGET_PACK_CATEGORIES)
    .forEach((c, i) => {
      const n = i + 1;
      slots.push(
        label(
          `category_${n}`,
          categoryDisplay(c.category),
          categoryDisplay(categoryLabel(c.category)),
        ),
        money(`category_${n}_monthly`, c.monthly, MONTHLY_ROUNDING),
        label(`category_${n}_group`, GROUP_WORDS[c.group]),
      );
    });

  // Labels are numbered over every row in saved order, so "Bills 2" is the same line however the
  // largest lines are picked.
  const entryLabel = createBudgetEntryAnonymiser();
  const labelled = picture.budgetRows.map((row) => ({ row, sent: entryLabel(row) }));
  labelled
    .filter(
      ({ row }) =>
        !row.isIncome && !row.notSet && !row.isEssential && row.category !== SAVINGS_CATEGORY,
    )
    .map(({ row, sent }) => ({ row, sent, monthly: budgetRowMonthly(row) }))
    .filter((l) => l.monthly > 0)
    .sort((a, b) => b.monthly - a.monthly)
    .slice(0, BUDGET_PACK_LINES)
    .forEach((l, i) => {
      const n = i + 1;
      const shown = l.row.name.trim() || l.sent;
      slots.push(
        label(`line_${n}`, shown, l.sent),
        money(`line_${n}_monthly`, l.monthly, MONTHLY_ROUNDING),
      );
    });

  return {
    status: "ready",
    questionId,
    slots,
    flags: { short, has_essentials: totals.hasEssentials, has_savings: totals.savings > 0 },
  };
}

const GROUP_WORDS = {
  essentials: "Essential",
  discretionary: "not marked Essential",
  savings: "savings",
} as const;

function buildTaxPack(picture: AskPicture): AskFigurePack {
  const questionId = "tax-estimate" as const;
  const due = picture.estimatedTaxDue;
  if (due.status !== "known") {
    return fromUnknown(questionId, due);
  }
  const { amount, untaxedIncome, taxYear, parts } = due.value;
  const slots: Array<AskSlot> = [
    money("estimate", amount, BALANCE_ROUNDING),
    money("income_outside_paye", untaxedIncome, BALANCE_ROUNDING),
    label("tax_year", taxYear),
  ];
  slots.push(
    money("income_tax", parts.incomeTax, BALANCE_ROUNDING),
    money("class_4_ni", parts.class4Ni, BALANCE_ROUNDING),
    money("paid_through_paye", parts.paidThroughPaye, BALANCE_ROUNDING),
  );
  return {
    status: "ready",
    questionId,
    slots,
    flags: {
      nothing_to_pay: amount === 0,
      has_class_4_ni: parts.class4Ni > 0,
      has_paye: parts.paidThroughPaye > 0,
    },
  };
}

function buildMortgagePack(sources: AskPackSources): AskFigurePack {
  const questionId = "mortgage-fix-end" as const;
  const { picture } = sources;
  if (picture.loanToValue.status !== "known") {
    return fromUnknown(questionId, picture.loanToValue);
  }
  // Loan to value counts the home's mortgages only, so the fix end must be one of theirs too.
  const buyToLet = new Set(
    sources.accounts.filter((a) => a.id && isBuyToLetAccount(a)).map((a) => a.id),
  );
  const ends = picture.fixedRateEnds
    .filter((e) => !buyToLet.has(e.accountId))
    .sort((a, b) => a.date.localeCompare(b.date));
  // The soonest fix still to end, else the latest that has ended.
  const end = ends.find((e) => !e.ended) ?? ends.at(-1);
  if (!end) {
    return missing(questionId, ["fixedRateEnd"]);
  }
  const ltv = picture.loanToValue.value;
  return {
    status: "ready",
    questionId,
    slots: [
      { id: "loan_to_value", kind: "percent", value: ltv.percent, sent: Math.round(ltv.percent) },
      money("home_value", ltv.homeValue, BALANCE_ROUNDING),
      money("mortgage_balance", ltv.mortgageBalance, BALANCE_ROUNDING),
      {
        id: "months_to_fix_end",
        kind: "months",
        value: end.monthsRemaining,
        sent: end.monthsRemaining,
      },
    ],
    flags: { fix_ended: end.ended, more_than_one_fix: ends.length > 1 },
  };
}

function buildPayPack(picture: AskPicture): AskFigurePack {
  const questionId = "pay-explained" as const;
  const takeHome = picture.takeHome;
  if (takeHome.status !== "known") {
    return fromUnknown(questionId, takeHome);
  }
  const t = takeHome.value;
  if (t.basis !== "worked-out") {
    // A typed take-home has no parts to explain.
    return missing(questionId, ["annualSalary"]);
  }
  const p = t.monthlyParts;
  const gross = p.takeHome + p.incomeTax + p.nationalInsurance + p.pension + p.studentLoan;
  return {
    status: "ready",
    questionId,
    slots: [
      money("pay_before_tax", gross, MONTHLY_ROUNDING),
      money("income_tax", p.incomeTax, MONTHLY_ROUNDING),
      money("national_insurance", p.nationalInsurance, MONTHLY_ROUNDING),
      money("pension", p.pension, MONTHLY_ROUNDING),
      money("student_loan", p.studentLoan, MONTHLY_ROUNDING),
      money("take_home", p.takeHome, MONTHLY_ROUNDING),
      label("tax_region", TAX_REGION_LABELS[t.region]),
      label("tax_year", t.taxYear),
    ],
    flags: {
      has_pension: p.pension > 0,
      has_student_loan: p.studentLoan > 0,
      scottish_rates: t.region === "SCOTLAND",
    },
  };
}

function buildHomePack(sources: AskPackSources): AskFigurePack {
  const questionId = "home-month-change" as const;
  // Months with a recorded value: a month where every account is carried had no check-in.
  const series = (sources.netWorthSeries ?? []).filter((p) => !p.allCarried);
  const current = series.at(-1);
  const previous = series.at(-2);
  if (!current || !previous) {
    return missing(questionId, ["checkInHistory"]);
  }
  const change = current.netWorth - previous.netWorth;
  const liability = new Map(current.accounts.map((a) => [a.accountId, a.isLiability]));
  // Each account's effect on net worth: a balance owed going up lowers it.
  const byType = new Map<string, number>();
  for (const d of selectAccountDeltas(previous, current)) {
    const effect = liability.get(d.accountId) ? -d.change : d.change;
    const type = String(anonymousAccountType(sources.accountTypes?.get(d.accountId)) || "Other");
    byType.set(type, (byType.get(type) ?? 0) + effect);
  }
  const added = new Set(current.addedAccountIds);
  const newAccounts = current.accounts
    .filter((a) => added.has(a.accountId))
    .reduce((sum, a) => sum + (a.isLiability ? -a.value : a.value), 0);

  const slots: Array<AskSlot> = [
    money("net_worth_now", current.netWorth, BALANCE_ROUNDING),
    money("net_worth_before", previous.netWorth, BALANCE_ROUNDING),
    money("change", Math.abs(change), BALANCE_ROUNDING),
    money("new_accounts", Math.abs(newAccounts), BALANCE_ROUNDING),
  ];
  [...byType.entries()]
    .filter(([, effect]) => effect !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, HOME_PACK_GROUPS)
    .forEach(([type, effect], i) => {
      const n = i + 1;
      slots.push(
        label(`group_${n}`, type),
        money(`group_${n}_change`, Math.abs(effect), BALANCE_ROUNDING),
        label(`group_${n}_direction`, effect > 0 ? "up" : "down"),
      );
    });
  return {
    status: "ready",
    questionId,
    slots,
    flags: {
      rose: change > 0,
      fell: change < 0,
      new_accounts_added: added.size > 0,
      new_accounts_lowered: newAccounts < 0,
    },
  };
}

/** The figure pack for one question, or what is missing to build it. */
export function buildAskFigurePack(
  questionId: AskQuestionId,
  sources: AskPackSources,
): AskFigurePack {
  switch (questionId) {
    case "budget-look-over":
      return buildBudgetPack(sources.picture);
    case "tax-estimate":
      return buildTaxPack(sources.picture);
    case "mortgage-fix-end":
      return buildMortgagePack(sources);
    case "pay-explained":
      return buildPayPack(sources.picture);
    case "home-month-change":
      return buildHomePack(sources);
  }
}

/** What the model is given for a ready pack: slot ids with their kind and sent value, and the flags. */
export interface AskModelPack {
  question: AskQuestionId;
  slots: Record<string, { kind: AskSlotKind; value: number | string }>;
  flags: Record<string, boolean>;
}

/** Code-unit order: unlike `localeCompare`, the same on every machine whatever its locale data. */
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The pack as the model sees it. Keys are sorted (code-unit order) so the same figures always give
 * the same text (and the same hash), whatever order the pack was built in.
 */
export function askPackForModel(pack: Extract<AskFigurePack, { status: "ready" }>): AskModelPack {
  const slots = Object.fromEntries(
    [...pack.slots]
      .sort((a, b) => byCodeUnit(a.id, b.id))
      .map((s) => [s.id, { kind: s.kind, value: s.sent }]),
  );
  const flags = Object.fromEntries(Object.entries(pack.flags).sort(([a], [b]) => byCodeUnit(a, b)));
  return { question: pack.questionId, slots, flags };
}
