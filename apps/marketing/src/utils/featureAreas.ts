import { MONEY_AREA_LINKS } from "./featureLinks";
import type { FeatureLink, MoneyAreaKey } from "./featureLinks";

/**
 * The marketing site's map of Flump (E42 S1): the five areas of the app, named and ordered as the
 * app's own navigation names them. The area pages read their words here; the AI connection's are in
 * `aiConnection.ts` and the features page's in `featuresPage.ts`.
 * Names, paths and menu lines come from `featureLinks.ts`, which every page loads, so never import
 * this file from the routes, the header or the footer: each page would then carry all of it.
 * Pure data (no React), so the Express server can read the paths.
 *
 * `featureAreas.test.ts` checks each area name against the web app's navigation labels.
 */

/** Which sample the "See it" section shows. `none` shows no sample section. */
type FeatureSample = "dashboard" | "breathing-room" | "savings-pension" | "debt-borrowing" | "none";

/** What every feature page has, whatever the shape of its facts. */
export interface FeatureSummary extends FeatureLink {
  h1: string;
  /** The one sentence under the h1 (copy guide 5.2). */
  lead: string;
  /** "More detail when you want it": deeper tools in the area. */
  depth: ReadonlyArray<string>;
  sample: FeatureSample;
  meta: { title: string; description: string };
}

export interface Feature extends FeatureSummary {
  /** "What you see": three short facts, each a thing the app shows today. */
  facts: readonly [string, string, string];
}

/**
 * One "What you see" fact on an area page: a few-word title and one short sentence that also reads
 * on its own (the home journey's stop shows the sentence alone). Kept short to scan (owner
 * feedback, 20 Dec 2026: the old three cards were wordy and hard to digest).
 */
interface AreaFact {
  title: string;
  text: string;
}

/** A titled group of "More detail" items, for an area whose deeper tools suit different people. */
interface DepthGroup {
  title: string;
  items: ReadonlyArray<string>;
}

export interface MoneyArea extends FeatureSummary {
  key: MoneyAreaKey;
  /**
   * "More detail" in titled groups, when the area's deeper tools are for different people (owner
   * feedback, 20 Dec 2026: Income splits PAYE from self-employed). `depth` then lists every item.
   */
  depthGroups?: ReadonlyArray<DepthGroup>;
  facts: readonly [AreaFact, AreaFact, AreaFact];
  /** Key of the label in `apps/web/public/locales/en/common.json` the name must equal. */
  appLabelKey: string;
}

/** Income's "More detail", employed and self-employed apart (owner feedback, 20 Dec 2026). */
const INCOME_DEPTH: ReadonlyArray<DepthGroup> = [
  {
    title: "PAYE",
    items: [
      "Scottish Income Tax rates",
      "Student loan plans and pension, including salary sacrifice",
      "Paid by the hour or a yearly salary",
    ],
  },
  {
    title: "Self-employed",
    items: [
      "Payments on account",
      "Receipts kept with each record",
      "Compare one tax year with another",
    ],
  },
];

export const MONEY_AREAS: ReadonlyArray<MoneyArea> = [
  {
    ...MONEY_AREA_LINKS.accounts,
    appLabelKey: "accounts",
    h1: "Accounts and net worth",
    lead: "See all your accounts together and what they add up to.",
    facts: [
      {
        title: "One list",
        text: "See your savings, pensions, cards and loans in one list with your net worth.",
      },
      {
        title: "Monthly check-in",
        text: "A short check-in each month keeps your figures current and shows how they change.",
      },
      {
        title: "Joint money",
        text: "Mark accounts and bills as joint with a partner, and Flump counts your share.",
      },
    ],
    depth: [
      "Your share of a joint account",
      "Choose whether your home, pension and student loan count",
      "Changes by account",
    ],
    sample: "dashboard",
    meta: {
      title: "Accounts and net worth | Flump",
      description:
        "List every account to see your net worth. A short monthly check-in shows how it changes. You type the figures in; no bank login is needed.",
    },
  },
  {
    ...MONEY_AREA_LINKS.budget,
    appLabelKey: "budget",
    h1: "Budget and breathing room",
    lead: "Add your income and regular spending to see what is left over each month and how long your savings would cover the essentials.",
    facts: [
      {
        title: "In and out",
        text: "Add your income and regular spending. Rent and mortgage payments count the same way.",
      },
      {
        title: "Breathing room",
        text: "How many months your savings would cover the essentials.",
      },
      {
        title: "Ballpark figures",
        text: "Start with ballpark figures and swap in your actual ones when it suits you.",
      },
    ],
    depth: [
      "Split spending into essential and flexible",
      "See an illustration of your income stopping",
      "Link your housing cost to your saved details",
    ],
    sample: "breathing-room",
    meta: {
      title: "Budget and breathing room | Flump",
      description:
        "See what is left over each month and how long your savings would cover the essentials, whether you rent or pay a mortgage.",
    },
  },
  {
    ...MONEY_AREA_LINKS.pay,
    appLabelKey: "taxAndPay",
    h1: "Income and take-home pay",
    lead: "See your take-home pay, estimate how a change would affect it and use other income tools like Self Assessment.",
    facts: [
      {
        title: "After tax",
        text: "Your pay after Income Tax, National Insurance, pension and student loan.",
      },
      {
        title: "Pay rise",
        text: "See how much of a pay rise you would keep.",
      },
      {
        title: "Self Assessment",
        text: "Records by tax year and an estimate of your bill, if you are self-employed or let property. Flump does not file anything with HMRC.",
      },
    ],
    depthGroups: INCOME_DEPTH,
    depth: INCOME_DEPTH.flatMap((group) => group.items),
    sample: "none",
    meta: {
      title: "Income: take-home pay and Self Assessment | Flump",
      description:
        "See your take-home pay under UK rules and how much of a pay rise you would keep. Self-employed or letting property: see an estimate of your tax bill.",
    },
  },
  {
    ...MONEY_AREA_LINKS["savings-and-pension"],
    appLabelKey: "savingsAndPension",
    h1: "Savings and retirement",
    lead: "Keep your savings, pension and retirement plan beside the rest of your figures.",
    facts: [
      {
        title: "Savings",
        text: "Each savings account with its rate (AER) and an estimate of how it could grow.",
      },
      {
        title: "Pension",
        text: "Your pension pots and what you and your employer pay in.",
      },
      {
        title: "Retirement",
        text: "See your retirement plan at lower, middle and higher growth with the assumptions behind it.",
      },
    ],
    depth: [
      "How much of this tax year's ISA allowance you have used",
      "A deposit timeline",
      "Investment returns",
    ],
    sample: "savings-pension",
    meta: {
      title: "Savings and retirement | Flump",
      description:
        "See your savings accounts with their rates and an estimate of growth beside your pension pots. Compare a retirement estimate with a target you set.",
    },
  },
  {
    ...MONEY_AREA_LINKS["debt-and-borrowing"],
    appLabelKey: "borrowing",
    h1: "Debt and borrowing",
    lead: "Add what you owe to compare payment strategies and see an estimate of when it could be paid off.",
    facts: [
      {
        title: "Paid-off dates",
        text: "See an estimate of when each card, loan and overdraft could be paid off. You can also see when a 0% deal ends.",
      },
      {
        title: "Payment strategies",
        text: "Compare paying the highest rate first with the smallest balance first.",
      },
      {
        title: "Mortgage",
        text: "Your repayment schedule and an estimate of what an overpayment would do.",
      },
    ],
    depth: [
      "Calculators for 0% deals, overdrafts, car finance and student loans",
      "Choose a month to have each debt paid off by",
      "An estimate of your mortgage payment when its fixed rate ends",
    ],
    sample: "debt-borrowing",
    meta: {
      title: "Debt and borrowing: cards, loans and mortgage | Flump",
      description:
        "See an estimate of when your debts could be paid off, when a 0% deal ends, and what a mortgage overpayment would do.",
    },
  },
];

/** One area's page, by its key. */
export const moneyArea = (key: MoneyAreaKey): MoneyArea => {
  const area = MONEY_AREAS.find((a) => a.key === key);
  if (!area) {
    throw new Error(`No money area ${key}`);
  }
  return area;
};

/**
 * The Retirement plan section on the Savings and retirement page (E42 S6c). Retirement
 * sits under Savings and retirement in the app. Flump sets no target and suggests no
 * contribution (copy guide 2.3, advice boundary R1 to R8).
 */
export const RETIREMENT_SECTION = {
  title: "Retirement plan",
  body: [
    "Set a target and see an estimate of your yearly income in retirement before tax and in today's prices. You can change the assumptions. It is an estimate, not a prediction.",
  ],
} as const;

/**
 * "Try it with your own numbers" (D9, plan section 4.4): the section's title and subtitle, and the
 * copy for the two debt calculators on Debt and borrowing (debt payoff and ISA or overpay mortgage),
 * one shown at a time under a toggle. The pay rise teaser on Income carries its own copy. The names
 * are the marketing site's own; the shared catalogue's do not change.
 */
export const TRY_IT = {
  title: "Try it with your own numbers",
  subtitle: "Nothing you enter here is saved. The starting figures are examples.",
  /** Names the toggle that shows one calculator at a time. */
  switcherLabel: "Choose a calculator",
  debtPayoff: {
    tab: "Debt payoff",
    title: "Two ways to pay off debts",
    /** One short sentence per way, the same weight for each. */
    methods: [
      "Highest rate first puts any extra on the debt with the highest interest rate.",
      "Smallest balance first puts any extra on the debt with the smallest balance.",
    ],
  },
  mortgageIsa: {
    tab: "ISA or overpay mortgage",
    lead: "If you have a mortgage",
    title: "Stocks and Shares ISA or overpay mortgage",
    line: "See the interest an overpayment could save beside what the same money could grow to in an ISA, at a rate you choose.",
  },
} as const;
