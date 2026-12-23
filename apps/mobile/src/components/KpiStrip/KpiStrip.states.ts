import { FIGURES as MORTGAGE_FIGURES } from "@flump/copy/mortgage";
import { samplePage } from "../../features/retirement/retirementSample";
import type { KpiStripProps } from "./KpiStrip";

const noop = () => {};
const links = { onAddBudget: noop, onAddSpending: noop } as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const kpiStripStates = {
  /** The renter of personas.ts: £125 left over, £1,800 on the credit card. */
  twoFigures: {
    ...links,
    strip: {
      first: { kind: "leftOver", figure: 125, leavesOut: null },
      second: { kind: "owed", figure: 1800 },
      collapsed: false,
      ratesNotice: null,
    },
  },
  /**
   * £240 short: "Short each month" over "£240", no minus, as Budget's hero. Where amounts are
   * hidden (Home, E12 S18) this and `twoFigures` draw the same: "Balance each month" over the
   * mask, so whether it is short is hidden too.
   */
  short: {
    ...links,
    strip: {
      first: { kind: "short", figure: 240, leavesOut: null },
      second: { kind: "owed", figure: 1800 },
      collapsed: false,
      ratesNotice: null,
    },
  },
  incomeOnly: {
    ...links,
    strip: {
      first: { kind: "incomeOnly", figure: 2085, leavesOut: null },
      second: { kind: "pension", figure: 9000 },
      collapsed: false,
      ratesNotice: null,
    },
  },
  prompt: {
    ...links,
    strip: {
      first: { kind: "unset" },
      second: { kind: "owed", figure: 1800 },
      collapsed: true,
      ratesNotice: null,
    },
  },
  refused: {
    ...links,
    strip: {
      first: {
        kind: "refused",
        notice:
          "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
      },
      second: { kind: "owed", figure: 1800 },
      collapsed: false,
      ratesNotice: null,
    },
  },
  pension: {
    ...links,
    strip: {
      first: { kind: "leftOver", figure: 125, leavesOut: null },
      second: { kind: "pension", figure: 9000 },
      collapsed: false,
      ratesNotice: null,
    },
  },
  leavesOut: {
    ...links,
    strip: {
      first: {
        kind: "leftOver",
        figure: 147,
        leavesOut:
          "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
      },
      second: { kind: "none" },
      collapsed: false,
      ratesNotice: null,
    },
  },
  loading: { ...links, loading: true },
  /**
   * The Budget tab's two figures for the renter (S10): £2,085 in, £1,810 going out. Going out is
   * spending only: the £150 saved is its own figure (owner answer 3B).
   */
  budgetFigures: {
    items: [
      { key: "money-in", label: "Money in each month", value: 2085, caption: "After tax" },
      {
        key: "going-out",
        label: "Going out each month",
        value: 1810,
        caption: "Bills and spending",
      },
    ],
  },
  /** Spending with no income row: money in is not set, never £0. */
  budgetIncomeUnknown: {
    items: [
      { key: "money-in", label: "Money in each month", value: null, caption: "After tax" },
      {
        key: "going-out",
        label: "Going out each month",
        value: 1810,
        caption: "Bills and spending",
      },
    ],
  },
  budgetPrompt: {
    items: [],
    emptyPrompt: "Add your income and spending to see money in and going out",
  },
  /** The Debt screen's two figures (S11): a date in words, then pounds. */
  debtFigures: {
    items: [
      {
        key: "debt-free",
        label: "Debt-free date",
        value: null,
        text: "January 2030",
        caption: "Estimate",
        explain:
          "Worked out from your saved balances, APRs and minimum payments. It assumes no new borrowing and that rates stay the same, apart from a 0% deal ending.",
      },
      { key: "monthly", label: "Paying each month", value: 305, caption: "Minimum payments" },
    ],
  },
  /** A rate missing: the one prompt with its one button (S11). */
  debtRatePrompt: {
    items: [],
    emptyPrompt: "Add the rate for your debt to see your debt-free date",
    emptyAction: { label: "Add a rate", onPress: () => undefined },
  },
  /** The Mortgage screen's three figures, stacked (S11), loan to value left out with its reason. */
  mortgageFigures: {
    items: [
      { key: "balance", label: "Remaining balance", value: 186_000 },
      { key: "rate", label: "Interest rate", value: null, text: "4.5%" },
      {
        key: "ltv",
        label: "Loan to value",
        value: null,
        explain: MORTGAGE_FIGURES.ltvExplain,
        emptyNote:
          "You have more than one property on Accounts, so we cannot tell which is your home.",
      },
    ],
  },
  /**
   * Web's Retirement strip (S21): four figures in the engine's words, each on its own line, built
   * by the engine from the sample household (`retirementSample.ts`), as the screen builds it.
   */
  retirementFigures: {
    stackAll: true,
    items: (samplePage.strip ?? []).map((card) => ({
      key: card.key,
      label: card.label,
      value: null,
      text: card.value,
      caption: card.subtext,
    })),
  },
} satisfies Record<string, KpiStripProps>;

/**
 * On a wide page (tablet plan, piece 3; the gallery shows them as on one): every figure in one row,
 * as web's strip from `sm`. The same props stack as above on a phone.
 */
export const kpiStripWideStates = {
  threeAcross: kpiStripStates.mortgageFigures,
  fourAcross: kpiStripStates.retirementFigures,
} satisfies Record<string, KpiStripProps>;

/**
 * The text size the gallery also shows `fourAcross` at: 130%, a common larger setting still under
 * the 150% step where the figures stack, so four still share the row, each card narrower.
 */
export const KPI_STRIP_FOUR_ACROSS_TEXT_SCALE = 1.3;
