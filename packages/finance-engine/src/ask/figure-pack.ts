import {
  BUILT_IN_BUDGET_CATEGORY_LABELS,
  createBudgetCategoryAnonymiser,
  createBudgetEntryAnonymiser,
} from "../anonymise.js";
import type { FinancialPicture } from "../picture/build.js";
import type { Figure } from "../picture/figure.js";
import type { MissingKey } from "../picture/input.js";
import { selectBudgetByCategory } from "../picture/selectors/budget-by-category.js";
import { budgetRowMonthly, SAVINGS_CATEGORY } from "../picture/selectors/budget-totals.js";
import type { AskQuestionId } from "./questions.js";

/**
 * The figures one preset question may talk about (in-app AI questions design, "Figure pack").
 * Built on the server from the saved financial picture, never from what a browser sends.
 *
 * Each slot carries two values. `value` is what the person sees: Flump's own exact figure, or
 * their own name for a budget line. `sent` is what the model sees: amounts rounded (to £10 for
 * monthly lines), labels replaced by Flump's neutral ones ("Bills 2"), so no
 * typed text and no exact amount leaves Flump. The model writes sentences that point at slot ids;
 * Flump fills in `value`, so a figure the model makes up has nowhere to go.
 */

export type AskSlotKind = "money" | "percent" | "months" | "label";

export interface AskSlot {
  id: string;
  kind: AskSlotKind;
  value: number | string;
  sent: number | string;
}

/** A missing fact the pack cannot be built without. */
export type AskMissing = MissingKey;

export type AskFigurePack =
  | {
      status: "ready";
      questionId: AskQuestionId;
      slots: Array<AskSlot>;
      /** Yes or no facts the model may use to choose its wording ("short"). */
      flags: Record<string, boolean>;
    }
  | {
      status: "missing";
      questionId: AskQuestionId;
      missing: Array<AskMissing>;
      /** The refusal line to show instead (rates not published), when the figure gives one. */
      notice?: string;
    };

/**
 * The parts of the financial picture the pack reads, and `housingPayment`, whose source tells the
 * server which data set the housing line comes from (AI data access). It is never sent.
 */
export type AskPicture = Pick<FinancialPicture, "budget" | "budgetRows" | "housingPayment">;

export interface AskPackSources {
  picture: AskPicture;
}

/** Monthly amounts are sent to the nearest £10. */
export const MONTHLY_ROUNDING = 10;

/** Up to this many budget categories and not-Essential lines go in the budget pack. */
export const BUDGET_PACK_CATEGORIES = 8;
export const BUDGET_PACK_LINES = 6;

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

/**
 * Debt words in a name the person typed, or the built-in category key "debt". A custom "Credit
 * card" category is left out like the built-in Debt category, and so is a "Car loan" line under
 * Bills. Mortgages count: an idea about a mortgage line is a mortgage idea.
 */
const DEBT_NAME =
  /\b(debts?|loans?|credit cards?|store cards?|overdrafts?|finance|hire purchase|BNPL|buy now,? pay later|repayments?|arrears|mortgages?)\b/i;

function isDebtName(name: string): boolean {
  return DEBT_NAME.test(name);
}

/** The display label of a budget category: a built-in one's fixed label, else as the person typed it. */
function categoryDisplay(category: string): string {
  return BUILT_IN_BUDGET_CATEGORY_LABELS[category.trim().toLowerCase()] ?? category;
}

/**
 * The budget pack both ideas questions read. Debt is left out (Fable ruling, 20 December 2026):
 * no debt payments figure, no category whose name is debt-like (`DEBT_NAME`), and no line whose
 * own name or category is, so the model has no debt slot to build a repayment idea on. Debt
 * payments stay inside the group totals (`essentials`, `not_essential`, `going_out`), so inside
 * `left_over` or `short_by`, and a debt-like line stays inside its other category's figure, but
 * none has a slot of its own. Savings are figures only. A short budget gets the same pack, with the
 * `short` flag so the wording can say so without urgency.
 */
function buildBudgetPack(questionId: AskQuestionId, picture: AskPicture): AskFigurePack {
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
    // One slot for the gap either way, always positive: "short" says which way it goes.
    money(short ? "short_by" : "left_over", Math.abs(totals.surplus), MONTHLY_ROUNDING),
  ];

  const categoryLabel = createBudgetCategoryAnonymiser();
  // A category is left out by its own name; a debt-like line inside another category ("Car loan"
  // under Bills) stays in that category's figure, as it stays in the group totals.
  selectBudgetByCategory(picture.budgetRows.filter((row) => !isDebtName(row.category)))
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
        !row.isIncome &&
        !row.notSet &&
        !row.isEssential &&
        row.category !== SAVINGS_CATEGORY &&
        !isDebtName(row.category) &&
        !isDebtName(row.name),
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

/** The figure pack for one question, or what is missing to build it. */
export function buildAskFigurePack(
  questionId: AskQuestionId,
  sources: AskPackSources,
): AskFigurePack {
  // Both ideas questions read the same budget figures.
  return buildBudgetPack(questionId, sources.picture);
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
