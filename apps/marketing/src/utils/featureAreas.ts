import { AI_USES } from "./aiConnection";

/**
 * The marketing site's map of Flump (E42 S1): the five areas of the app, named and ordered as the
 * app's own navigation names them, plus the AI connection. Every feature page, the Features menu,
 * the footer and the "Part of one picture" strip read this one file, so they cannot drift apart.
 * Pure data (no React), so the Express server can read the paths.
 *
 * `featureAreas.test.ts` checks each area name against the web app's navigation labels.
 */

export type MoneyAreaKey =
  | "accounts"
  | "budget"
  | "pay"
  | "savings-and-pension"
  | "debt-and-borrowing";
type FeatureKey = MoneyAreaKey | "ai-connection";

/** Which sample the "See it" section shows. `none` shows no sample section. */
type FeatureSample = "dashboard" | "breathing-room" | "savings-pension" | "debt-borrowing" | "none";

/** What every feature page has, whatever the shape of its facts. */
export interface FeatureSummary {
  key: FeatureKey;
  /** The app's own name for the area, used as the small label, menu label and strip label. */
  name: string;
  path: `/features/${FeatureKey}`;
  /** One line under the name in the desktop Features menu. */
  menuDescription: string;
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
    key: "accounts",
    appLabelKey: "accounts",
    name: "Accounts",
    path: "/features/accounts",
    menuDescription: "Every account and your net worth",
    h1: "Accounts and net worth",
    lead: "Every account in one clear view, added up into your net worth.",
    facts: [
      {
        title: "One list",
        text: "Savings, pensions, cards and loans in one list, added up into your net worth.",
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
      "Choose what counts towards net worth",
      "Changes by account",
    ],
    sample: "dashboard",
    meta: {
      title: "Accounts and net worth | Flump",
      description:
        "Every account in one list, your net worth, and a short monthly check-in that shows how it changes. You type the figures in; no bank login is needed.",
    },
  },
  {
    key: "budget",
    appLabelKey: "budget",
    name: "Budget",
    path: "/features/budget",
    menuDescription: "What is left over each month",
    h1: "Budget and breathing room",
    lead: "Your monthly income and spending, what is left over, and how long your savings would last.",
    facts: [
      {
        title: "In and out",
        text: "Your income and regular spending, with rent or mortgage counted the same way.",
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
    key: "pay",
    appLabelKey: "taxAndPay",
    name: "Income",
    path: "/features/pay",
    menuDescription: "Take-home pay, and Self Assessment if you need it",
    h1: "Income and take-home pay",
    lead: "Your take-home pay, an estimate of how a change would affect it, and other income tools like Self Assessment.",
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
    key: "savings-and-pension",
    appLabelKey: "savingsAndPension",
    name: "Savings and retirement",
    path: "/features/savings-and-pension",
    menuDescription: "Savings, pension pots and retirement plan",
    h1: "Savings and retirement",
    lead: "Your savings, pension and retirement plan, beside the rest of your figures.",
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
        text: "Your retirement plan at lower, middle and higher growth, with the assumptions shown.",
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
        "Savings accounts with their rates and an estimate of growth, and your pension pots. See a retirement estimate against a target you set.",
    },
  },
  {
    key: "debt-and-borrowing",
    appLabelKey: "borrowing",
    name: "Debt and borrowing",
    path: "/features/debt-and-borrowing",
    menuDescription: "What you owe and when it could be paid off",
    h1: "Debt and borrowing",
    lead: "What you owe, repayment strategies and an estimated timeline to pay it off.",
    facts: [
      {
        title: "Paid-off dates",
        text: "Cards, loans and overdrafts with an estimate of when each could be paid off, and when a 0% deal ends.",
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

/**
 * The AI connection, presented like any other feature (owner, 20 November 2026). Access stays with
 * the accounts the owner switches on, so every line here is true for a tester whose account is not.
 */
export const AI_CONNECTION: Feature = {
  key: "ai-connection",
  // One name with the app (feature review, 9 Dec 2026): the page keeps its address.
  name: "Connect AI",
  path: "/features/ai-connection",
  menuDescription: "Use your own AI assistant with your saved figures",
  h1: "Connect AI",
  lead: "Use Claude, ChatGPT or another AI assistant with the figures you keep in Flump.",
  // The three plain uses (owner, 21 December 2026), in the words of the page's cards.
  facts: [AI_USES[0].text, AI_USES[1].text, AI_USES[2].text],
  depth: [],
  sample: "none",
  meta: {
    title: "Connect AI | Flump",
    description:
      "Use your own AI assistant with your Flump figures. Ask questions, set Flump up from your spreadsheet and keep your work records up to date.",
  },
};

/** How a tester gets the AI connection: the tile wording the coordinator decided on 20 November 2026. */
export const AI_CONNECTION_ACCESS = "Switched on for an account on request during testing.";

/** The same note once Flump Plus is open to everyone, when Connect AI comes with Plus. */
export const AI_CONNECTION_PLUS_ACCESS = "Part of Flump Plus.";

/** The five areas, then the AI connection: the order of the Features menu and the features page. */
export const FEATURES: ReadonlyArray<FeatureSummary> = [...MONEY_AREAS, AI_CONNECTION];

/** The "Flump features" page (D1: never "What Flump covers"). */
export const FEATURES_INDEX = {
  path: "/features",
  navLabel: "Features",
  /** The home page's features band and its link name the page this way. */
  title: "Flump features",
  /** The Features menu and the footer (the approved features prototype, 27 Nov 2026). */
  menuLabel: "All features",
  menuDescription: "The full list, one line each",
  heading: "Everything Flump does",
  lead: "You add your figures once. Flump shows your net worth, what is left over each month, your income, your savings and what you owe.",
  hint: "Select a line to read a little more.",
  meta: {
    title: "Flump features | Flump",
    description:
      "Every Flump feature in one list, grouped by area: accounts, budget, income, savings and retirement, debt and borrowing, and Connect AI.",
  },
} as const;

/**
 * The Retirement plan section on the Savings and retirement page (E42 S6c). Retirement is open to
 * every tester and sits under Savings and retirement in the app. Flump sets no target and suggests no
 * contribution (copy guide 2.3, advice boundary R1 to R8).
 */
export const RETIREMENT_SECTION = {
  title: "Retirement plan",
  body: [
    "Set a target and see an estimate of your yearly income in retirement, before tax and in today's prices. You can change the assumptions. It is an estimate, not a prediction.",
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
