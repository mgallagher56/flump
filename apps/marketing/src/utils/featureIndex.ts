import type { FeatureKey } from "@flump/api-contract";
import { AI_CONNECTION } from "./aiConnection";
import { MONEY_AREAS } from "./featureAreas";
import type { MoneyAreaKey } from "./featureLinks";
import { isAreaOpen } from "./openAreas";
import { BUDGET_FOR_TWO, GROUP_EXPENSES, SELF_EMPLOYED } from "./switchedPages";

/**
 * The grouped index on /features (owner, 26 November 2026, option A): every feature the app offers
 * as one line, grouped by the app's areas in its navigation order. Pure data (no React).
 *
 * One source of truth: each line names where it lives in the app as a page (and section) of the
 * functionality map (`docs/system/functionality-map/pages/web/`), which `check:laws` ties to the
 * app's routes. `featureIndex.test.ts` fails when a signed-in page in that map is neither listed
 * here nor in `PAGES_NOT_LISTED`, when a line points at a page or section the map no longer has,
 * or when a page is missing from `docs/pages_and_features.md`.
 *
 * Features behind an off switch (connected banks) are not listed (owner, same day), and households
 * are never named: the shared budget is "A budget for two". A line added from 24 December 2026 for a feature with its own switch names that switch (`key`, or its page's
 * own `isOpen`), and the page leaves it out until the switch is on for everyone (`openFeatureGroups`).
 */

/** A quiet label on a line that is off until switched on. */
export type FeatureTag = "off-by-default";

export const FEATURE_TAG_LABELS: Record<FeatureTag, string> = {
  "off-by-default": "Off by default",
};

/** Where a line lives in the app: a functionality map page id, and a section id inside it. */
type AppPlace = { page: string; section?: string } | { appWide: "theme" };

export interface FeatureLine {
  /** The line's anchor on /features (`/features#<id>`), unique on the page. */
  id: string;
  name: string;
  /** What the reader does with it, in sentence case with no full stop, 13 words at most (the approved features prototype, 27 Nov 2026). */
  line: string;
  /** Two or three sentences, shown when the line is opened. */
  detail: ReadonlyArray<string>;
  plusNote?: string;
  app: AppPlace;
  /** The page (and section) on this site that says more. */
  more?: { href: string; page: string };
  tag?: FeatureTag;
  /** The feature's own rollout switch: the line shows only once it is on for everyone. */
  key?: FeatureKey;
  /** In place of `key`, the switch of the line's own page (`utils/switchedPages.ts`). */
  isOpen?: () => boolean;
}

export interface FeatureGroup {
  key: MoneyAreaKey | "home" | "ai-connection" | "settings";
  name: string;
  lines: ReadonlyArray<FeatureLine>;
}

const area = (key: MoneyAreaKey) => {
  const found = MONEY_AREAS.find((a) => a.key === key);
  if (!found) {
    throw new Error(`Unknown area ${key}`);
  }
  return found;
};

const areaLink = (key: MoneyAreaKey, anchor: string) => ({
  href: `${area(key).path}#${anchor}`,
  page: area(key).name,
});

const AI_PAGE = { page: AI_CONNECTION.name };

const isYearPlanOpen = () => isAreaOpen("yearPlan");

export const FEATURE_GROUPS: ReadonlyArray<FeatureGroup> = [
  {
    key: "home",
    name: "Home and setup",
    lines: [
      {
        id: "guided-setup",
        name: "Guided setup",
        line: "Add your figures in four short steps",
        detail: [
          "Enter your income, housing, savings and any debts in four steps. Ballpark figures are enough.",
          "You can save and come back to it later.",
        ],
        app: { page: "onboarding" },
        more: { href: "/#start", page: "Home" },
      },
      {
        id: "home-page",
        name: "Your money",
        line: "See your net worth and your main figures on one page",
        detail: [
          "Your net worth is at the top, with a card for areas such as budget, savings and debts underneath.",
          "It also shows when your monthly check-in is due.",
        ],
        app: { page: "dashboard" },
        more: areaLink("accounts", "see-it"),
      },
      {
        id: "choose-sections",
        name: "Choose your sections",
        line: "Choose and order the sections you see",
        detail: [
          "Pick the sections for your Home page and put them in the order you want.",
          "Turn areas you do not use off in Settings, and back on at any time.",
        ],
        app: { page: "dashboard", section: "change-page" },
      },
    ],
  },
  {
    key: "accounts",
    name: area("accounts").name,
    lines: [
      {
        id: "accounts-list",
        name: "Accounts list",
        line: "List what you own and what you owe",
        detail: [
          "Add current accounts, savings, pensions, property, cards and loans, each with its balance.",
          "You type the figures in yourself, so no bank login is needed.",
        ],
        app: { page: "accounts", section: "accounts-lists" },
        more: areaLink("accounts", "what-you-see"),
      },
      {
        id: "net-worth",
        name: "Net worth",
        line: "See what you own minus what you owe",
        detail: [
          "Flump adds up what you own and takes away what you owe.",
          "The result is your net worth, shown at the top of your Home page.",
        ],
        app: { page: "accounts", section: "net-worth-summary" },
        more: areaLink("accounts", "what-you-see"),
      },
      {
        id: "monthly-check-in",
        name: "Monthly check-in",
        line: "Update your balances once a month",
        detail: [
          "Once a month, a short check-in asks for each account's new balance.",
          "Afterwards you see a brief summary of the month. You choose the day it is due.",
        ],
        app: { page: "accounts", section: "check-in-sheet" },
        more: areaLink("accounts", "what-you-see"),
      },
      {
        id: "net-worth-history",
        name: "Net worth history",
        line: "Track how your net worth changes each month",
        detail: [
          "A chart of your net worth across the months you have checked in.",
          "See which accounts changed and by how much. You can add earlier months too.",
        ],
        app: { page: "history" },
        more: areaLink("accounts", "what-you-see"),
      },
      {
        id: "account-goals",
        name: "Account goals",
        line: "Set a target for your savings",
        detail: [
          "Set a savings target or another goal on an account and see how far along it is.",
          "Update a balance in a moment from the account's own page.",
        ],
        app: { page: "account-detail", section: "goal-section" },
      },
      {
        id: "joint-accounts",
        name: "Joint accounts",
        line: "Count only your share of a joint account",
        detail: [
          "Switch on Partner mode under What you use in Settings. Then mark an account as joint and enter your share.",
          "Your net worth then counts your share, and the account page shows the whole value too.",
        ],
        app: { page: "accounts", section: "add-account-dialog" },
        more: areaLink("accounts", "more-detail"),
      },
      {
        id: "net-worth-choices",
        name: "What counts in your net worth",
        line: "Choose whether your home, pension and student loan count",
        detail: [
          "Count your pensions, your student loan and property you own minus its mortgage, or leave any of them out.",
          "Pensions are left out until you turn them on.",
          "Change it in Settings, and every page follows.",
        ],
        app: { page: "settings", section: "net-worth-choices" },
        more: areaLink("accounts", "more-detail"),
      },
    ],
  },
  {
    key: "budget",
    name: area("budget").name,
    lines: [
      {
        id: "income-and-spending",
        name: "Income and spending",
        line: "List what comes in and what goes out",
        detail: [
          "List your income and your regular spending by category, such as housing and bills.",
          "Rent and mortgage payments are counted the same way. Ballpark figures are enough to start.",
        ],
        app: { page: "budget", section: "category-list" },
        more: areaLink("budget", "what-you-see"),
      },
      {
        id: "left-over",
        name: "Left over each month",
        line: "See what is left over each month, or how much you are short",
        detail: [
          "Flump takes your spending from your income.",
          "It shows what is left over each month, or how much you are short.",
        ],
        app: { page: "budget", section: "overview" },
        more: areaLink("budget", "what-you-see"),
      },
      {
        id: "breathing-room",
        name: "Breathing room",
        line: "Find out how long your savings would cover the essentials",
        detail: [
          "Breathing room is how long your savings would cover the essentials.",
          "It divides your current accounts, savings and investments by your essential spending each month.",
        ],
        app: { page: "budget", section: "breathing-room" },
        more: areaLink("budget", "see-it"),
      },
      {
        id: "essential-and-flexible",
        name: "Essential and flexible",
        line: "Mark which costs are essential",
        detail: [
          "Tag each spending line as essential or flexible.",
          "Breathing room uses the essential lines only.",
        ],
        app: { page: "budget", section: "editor" },
        more: areaLink("budget", "more-detail"),
      },
      {
        id: "income-stopping",
        name: "If your income stopped",
        line: "Check how long your savings would last",
        detail: [
          "Model a pause in your income and see how long your savings would last.",
          "It is an illustration only and changes none of your saved figures.",
        ],
        app: { page: "budget", section: "runway-calculator" },
        more: areaLink("budget", "more-detail"),
      },
      {
        id: "year-plan",
        name: "Year plan",
        line: "See your budget across twelve months",
        detail: [
          "Each month shows what comes in, what goes out and what is left over.",
          "You choose the month your year starts.",
        ],
        app: { page: "year-plan", section: "months" },
        key: "yearPlan",
      },
      {
        id: "money-in-and-out",
        name: "Money in and out",
        line: "See a whole year of your budget added up by group",
        detail: [
          "Flump adds up the twelve months in your year plan.",
          "It shows what comes in and how much goes on each group, such as housing and bills.",
        ],
        app: { page: "year-plan", section: "money-in-and-out" },
        key: "moneyInOut",
        isOpen: isYearPlanOpen,
      },
      {
        id: "goals-in-order",
        name: "Goals in order",
        line: "Put your goals and debts in the order you choose",
        detail: [
          "Flump counts what your budget leaves each month towards the first one, then the next.",
          "It shows an estimate of the month each could be done, and never suggests an order.",
        ],
        plusNote: "Keeping an order of your goals is part of Flump Plus.",
        app: { page: "year-plan", section: "goals-in-order" },
        key: "goalsInOrder",
        isOpen: isYearPlanOpen,
      },
      {
        id: "linked-figures",
        name: "Enter each figure once",
        line: "Change your pay or housing in one place and your budget follows",
        detail: [
          "Your take-home pay, housing cost and savings payments feed your budget from where you saved them.",
          "Change one and your budget follows.",
        ],
        app: { page: "budget", section: "link-notice" },
        more: areaLink("budget", "more-detail"),
      },
      {
        id: "shared-costs",
        name: GROUP_EXPENSES.name,
        line: "Share costs with other people and see who owes what",
        detail: [
          "Add what each person paid and Flump works out who owes what.",
          "It is always free to use. To start a group, turn it on under What you use in Settings.",
        ],
        app: { page: "split-costs", section: "groups" },
        more: { href: GROUP_EXPENSES.path, page: GROUP_EXPENSES.name },
        key: "splitCosts",
      },
      {
        id: "budget-for-two",
        name: BUDGET_FOR_TWO.name,
        line: "See the costs you choose to share in one budget",
        detail: [
          "Flump adds up your shared costs into one total for the two of you.",
          "Nothing is shared until you choose it. Either of you can stop at any time.",
        ],
        app: { page: "budget" },
        more: { href: BUDGET_FOR_TWO.path, page: BUDGET_FOR_TWO.name },
        isOpen: BUDGET_FOR_TWO.isOpen,
      },
    ],
  },
  {
    key: "pay",
    name: area("pay").name,
    lines: [
      {
        id: "take-home-pay",
        name: "Take-home pay",
        line: "See an estimate of your take-home pay",
        detail: [
          "Enter your salary to see an estimate of your take-home pay under UK rules.",
          "It shows Income Tax, National Insurance, pension and student loan line by line.",
        ],
        app: { page: "take-home" },
        more: areaLink("pay", "what-you-see"),
      },
      {
        id: "pay-rise",
        name: "Pay rise",
        line: "Work out how much of a pay rise you would keep",
        detail: [
          "Model a pay rise to see how much more you would take home each month.",
          "It is an illustration and does not change your saved salary.",
        ],
        app: { page: "take-home", section: "scenario-zone" },
        more: areaLink("pay", "try-it"),
      },
      {
        id: "self-assessment",
        name: "Self Assessment",
        line: "See an estimate of your tax bill",
        detail: [
          "For self-employment, letting property or other income outside PAYE.",
          "Keep income and costs for each tax year and see an estimate of your tax bill. Flump does not file anything with HMRC.",
        ],
        app: { page: "self-assessment" },
        more: areaLink("pay", "what-you-see"),
        tag: "off-by-default",
      },
      {
        id: "income-by-source",
        name: "Income sources",
        line: "Keep each kind of income in its own records",
        detail: [
          "Self-employment, rental, savings and PAYE income each have their own records.",
          "Rental records can include your share of a property and your mortgage interest.",
        ],
        app: { page: "self-assessment-source" },
        more: areaLink("pay", "more-detail"),
        tag: "off-by-default",
      },
      {
        id: "receipts",
        name: "Receipts",
        line: "Attach each receipt to its record",
        detail: [
          "Attach a photo or PDF of a receipt to the record it belongs to.",
          "Open it again from the same record when you need it.",
        ],
        app: { page: "self-assessment-source", section: "records-section" },
        more: areaLink("pay", "more-detail"),
        tag: "off-by-default",
      },
      {
        id: "payments-on-account",
        name: "Payments on account",
        line: "See an estimate of your advance tax payments",
        detail: [
          "Payments on account are advance payments towards next year's tax bill.",
          "Flump shows an estimate of them beside your tax bill.",
        ],
        app: { page: "self-assessment", section: "calculated-figures" },
        more: areaLink("pay", "more-detail"),
        tag: "off-by-default",
      },
      {
        id: "compare-tax-years",
        name: "Compare tax years",
        line: "Compare one tax year with another",
        detail: [
          "See this tax year's figures beside last year's.",
          "Copy recurring records into a new tax year instead of typing them again.",
        ],
        app: { page: "self-assessment", section: "year-by-year-drawer" },
        more: areaLink("pay", "more-detail"),
        tag: "off-by-default",
      },
      {
        id: "work-log",
        name: "Work log",
        line: "Log your hours, or run a timer while you work",
        detail: [
          "Add each piece of work with its client, date, hours and rate, or start a timer and save the time.",
          "Find it with the Income pages. It is on from the start if you are mainly self-employed, and you can switch it on in Settings.",
        ],
        app: { page: "invoicing", section: "work-log-panel" },
        more: { href: `${SELF_EMPLOYED.path}#how`, page: SELF_EMPLOYED.name },
        key: "workLog",
      },
      {
        id: "invoices",
        name: "Invoices",
        line: "Turn logged work into numbered invoices",
        detail: [
          "Pick the work to bill and use your own invoice number.",
          "Print the invoice or save it as a PDF.",
        ],
        app: { page: "invoicing", section: "invoices-panel" },
        more: { href: `${SELF_EMPLOYED.path}#how`, page: SELF_EMPLOYED.name },
        key: "workLog",
      },
    ],
  },
  {
    key: "savings-and-pension",
    name: area("savings-and-pension").name,
    lines: [
      {
        id: "savings-accounts",
        name: "Savings accounts",
        line: "Check each account's balance, rate and interest",
        detail: [
          "Each savings account with its balance and interest rate (AER).",
          "See an estimate of the interest over the next 12 months.",
        ],
        app: { page: "savings", section: "accounts-list" },
        more: areaLink("savings-and-pension", "what-you-see"),
      },
      {
        id: "isa-allowance",
        name: "ISA allowance",
        line: "Track an estimate of the ISA allowance you have used",
        detail: [
          "See an estimate of how much of this tax year's ISA allowance you have used.",
          "It counts your saved monthly amount into each adult ISA for every month since 6 April. Lump sums are not counted.",
        ],
        app: { page: "savings", section: "hero-and-kpis" },
        more: areaLink("savings-and-pension", "more-detail"),
      },
      {
        id: "savings-growth",
        name: "How savings could grow",
        line: "See an estimate of how your savings could grow",
        detail: [
          "See an estimate of how your savings could grow at their rates.",
          "Model a different monthly amount. It is an illustration, and the assumptions are shown.",
        ],
        app: { page: "savings", section: "scenario-zone" },
        more: areaLink("savings-and-pension", "what-you-see"),
      },
      {
        id: "time-to-target",
        name: "Time to a target",
        line: "Find out when your savings could reach a target",
        detail: [
          "Enter a target such as a deposit to see an estimate of when your savings could reach it.",
          "Change the monthly amount to see how the date moves.",
        ],
        app: { page: "savings", section: "scenario-zone" },
        more: areaLink("savings-and-pension", "more-detail"),
      },
      {
        id: "investment-returns",
        name: "Investment returns",
        line: "See an estimate of what your investments returned",
        detail: [
          "Flump estimates what your investments returned from the balances you record each month.",
          "It allows for what you pay in, and shows on each investment account's own page.",
        ],
        app: { page: "account-detail", section: "balance-history" },
        more: areaLink("savings-and-pension", "more-detail"),
      },
      {
        id: "pension-pots",
        name: "Pension pots",
        line: "Keep your pots and what goes into them in one place",
        detail: [
          "Add your pension pots with their values.",
          "See what you and your employer pay in each month.",
        ],
        app: { page: "pension" },
        more: areaLink("savings-and-pension", "what-you-see"),
      },
      {
        id: "pension-contributions",
        name: "Contribution changes",
        line: "Work out what a change would do to your take-home pay",
        detail: [
          "Model a change to what you pay into your pension, including salary sacrifice.",
          "See what it would do to your take-home pay. Nothing is saved.",
        ],
        app: { page: "pension", section: "scenario-zone" },
        more: areaLink("savings-and-pension", "what-you-see"),
      },
      {
        id: "retirement-plan",
        name: "Retirement plan",
        line: "Plan with an estimate of your income in retirement",
        detail: [
          "Set your own target and see an estimate of your yearly retirement income in today's prices.",
          "The assumptions are listed, and you can change them.",
        ],
        app: { page: "retirement" },
        more: areaLink("savings-and-pension", "retirement"),
      },
    ],
  },
  {
    key: "debt-and-borrowing",
    name: area("debt-and-borrowing").name,
    lines: [
      {
        id: "cards-and-loans",
        name: "Cards and loans",
        line: "List every debt with its rate",
        detail: [
          "List your credit cards, loans and overdrafts with their balances and rates.",
          "See an estimate of your debt-free date and when any 0% deal ends.",
        ],
        app: { page: "debt", section: "debts-list" },
        more: areaLink("debt-and-borrowing", "what-you-see"),
      },
      {
        id: "pay-extra",
        name: "Which debt to pay first",
        line: "Compare payment strategies for your debts",
        detail: [
          "Model paying a bit extra each month.",
          "Compare payment strategies, such as paying the highest rate first or the smallest balance first, and the interest for each.",
        ],
        app: { page: "debt", section: "scenario-zone" },
        more: areaLink("debt-and-borrowing", "try-debt-payoff"),
      },
      {
        id: "uk-debt-tools",
        name: "Other debt estimates",
        line: "See estimates for 0% deals, overdrafts, car finance and student loans",
        detail: [
          "Estimates for a 0% balance transfer, an arranged overdraft, a car finance final payment and a student loan.",
          "The student loan estimate uses the UK plans.",
        ],
        app: { page: "debt", section: "uk-debt-calculators" },
        more: areaLink("debt-and-borrowing", "what-you-see"),
      },
      {
        id: "mortgage",
        name: "Mortgage",
        line: "Track your balance, rate and repayment schedule",
        detail: [
          "See your remaining balance, monthly payment, rate and years left.",
          "The repayment schedule shows how the balance falls over time.",
        ],
        app: { page: "mortgage" },
        more: areaLink("debt-and-borrowing", "what-you-see"),
      },
      {
        id: "overpayment",
        name: "Overpayments",
        line: "Find out what paying extra could save",
        detail: [
          "Model an overpayment and see an estimate of the interest and time it could save.",
          "It is an illustration and changes none of your saved figures.",
        ],
        app: { page: "mortgage", section: "scenario-zone" },
        more: areaLink("debt-and-borrowing", "what-you-see"),
      },
      {
        id: "fixed-rate-end",
        name: "When a fixed rate ends",
        line: "See an estimate of your payment afterwards",
        detail: [
          "See an estimate of your monthly payment when your fixed rate ends.",
          "Try a higher or lower rate to see the difference.",
        ],
        app: { page: "mortgage", section: "scenario-zone" },
        more: areaLink("debt-and-borrowing", "more-detail"),
      },
      {
        id: "overpay-or-save",
        name: "Overpay or save",
        line: "Compare an overpayment with saving in an ISA",
        detail: [
          "Compare the interest an overpayment could save with what the same money could grow to in an ISA.",
          "You choose the ISA rate.",
        ],
        app: { page: "mortgage", section: "scenario-zone" },
        more: areaLink("debt-and-borrowing", "try-mortgage-isa"),
      },
      {
        id: "loan-to-value",
        name: "Loan to value",
        line: "Check your mortgage against your home's value",
        detail: [
          "Loan to value (LTV) is your mortgage as a share of your home's value.",
          "Flump shows your LTV against common bands, and how much less you would need to owe to reach each.",
        ],
        app: { page: "mortgage", section: "hero-and-kpis" },
        more: areaLink("debt-and-borrowing", "more-detail"),
      },
      {
        id: "buy-to-let",
        name: "Buy to let",
        line: "Keep a rental mortgage beside your own and see its yield",
        detail: [
          "Keep a buy-to-let mortgage beside your own home's.",
          "See its yield, using the rent from your Self Assessment records.",
        ],
        app: { page: "mortgage", section: "btl-overview" },
      },
      {
        id: "mortgage-estimates",
        name: "Mortgage estimates",
        line: "Work out estimated loan sizes from your figures",
        detail: [
          "Your saved pay and budget show what is left each month before housing.",
          "Then see estimated loan sizes from a monthly payment or an income multiple, and an estimate of Stamp Duty.",
        ],
        app: { page: "mortgage-estimates" },
      },
    ],
  },
  {
    key: "ai-connection",
    name: AI_CONNECTION.name,
    lines: [
      {
        id: "ask-ai",
        name: "Ask an AI assistant",
        line: "Ask about your saved figures in your own words",
        detail: [
          "Connect Claude, ChatGPT or another AI assistant and ask about your figures in your own words.",
          "Tax and debt figures are calculated by Flump, not by the AI model.",
        ],
        app: { page: "settings", section: "ai-connections" },
        more: { href: `${AI_CONNECTION.path}#setup`, ...AI_PAGE },
      },
      {
        id: "ai-imports",
        name: "Imports to review",
        line: "Check suggested changes before anything is saved",
        detail: [
          "If you allow it, an assistant can suggest balances and changes to your records. This is off by default.",
          "Nothing is saved until you tick the changes you want and save them, and you can undo saved changes for 30 days.",
        ],
        app: { page: "imports" },
        more: { href: `${AI_CONNECTION.path}#your-control`, ...AI_PAGE },
      },
    ],
  },
  {
    key: "settings",
    name: "Settings and your data",
    lines: [
      {
        id: "download-data",
        name: "Download your data",
        line: "Download your data as one file, or as a spreadsheet",
        detail: [
          "Download everything you have saved in Flump as one file, or as a spreadsheet without your receipt files.",
          "You can do this from Settings at any time.",
        ],
        app: { page: "settings", section: "data-export" },
        more: { href: "/security#download-figures", page: "Security" },
      },
      {
        id: "reset-data",
        name: "Start again",
        line: "Delete your figures and keep your login",
        detail: [
          "Delete all your saved figures and start again with an empty account.",
          "Your login stays. This cannot be undone.",
        ],
        app: { page: "settings", section: "reset-financial-data" },
      },
      {
        id: "delete-account",
        name: "Delete your account",
        line: "Close your account and delete your saved data",
        detail: [
          "Delete your account and your saved data from Settings.",
          "This cannot be undone.",
        ],
        app: { page: "settings", section: "delete-account" },
        more: { href: "/security#delete-account", page: "Security" },
      },
      {
        id: "light-and-dark",
        name: "Light and dark",
        line: "Choose a light or a dark look",
        detail: [
          "Use Flump in a light or a dark theme, or let it follow your device.",
          "The switch is in the header, here and in the app.",
        ],
        app: { appWide: "theme" },
        more: { href: "/accessibility", page: "Accessibility" },
      },
    ],
  },
];

/**
 * Signed-in pages in the functionality map that have no line, and why. The test fails on any
 * signed-in page that is in neither list, so a new page cannot slip past the index.
 */
export const PAGES_NOT_LISTED: Readonly<Record<string, string>> = {
  "import-review": "Part of 'Imports to review': the page that opens one import.",
  "terms-acceptance": "This is agreeing to the terms and is not a feature.",
  welcome: "The intro tour shown once before setup: it walks through the areas listed here.",
  "household-join": "Part of 'budget-for-two': joining through a link the other person sent.",
  profile: "Your details and the facts the figures use; each line names the page that uses them.",
  plus: "Choosing and paying for Flump Plus, the paid plan: what it adds is on the pricing page.",
  business: "Behind an off switch (22 December 2026): gets its line when it opens to everyone.",
  "business-costs": "Part of 'business': what the company pays for.",
  "business-payments": "Part of 'business': each payment, its receipt and what the company owes.",
  "business-money-in":
    "Part of 'business': what came in and how each month compares with what was paid.",
  "business-dates": "Part of 'business': the deadlines the person types in.",
  "business-people": "Part of 'business': who is in it and what each of them can do.",
  "business-join": "Part of 'business': joining through a link the owner sent.",
  "your-year": "Behind an off switch (23 December 2026): gets its line when it opens to everyone.",
  "connect-app-approve":
    "One step of connecting an AI app. It is behind an off switch (26 December 2026).",
  "clear-view": "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "view-access-give":
    "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "view-access-change":
    "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "view-list": "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "view-person":
    "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "plan-a-change":
    "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "plan-a-change-plan":
    "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  start: "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "start-ai": "Behind an off switch (25 December 2026): gets its line when it opens to everyone.",
  "split-costs-group": "Part of 'split-costs': one group, its costs and settling up.",
  "split-join": "Part of 'split-costs': joining a group somebody shared.",
  "plus-return":
    "Part of 'plus': where Stripe Checkout returns people while the payment is confirmed.",
  "plus-join":
    "Part of 'plus': joining a plan somebody else pays for, behind an off switch (22 December 2026).",
};

/** "Start here": a few goals in plain words, each pointing at the lines it involves. */
export const START_HERE: ReadonlyArray<{ goal: string; lines: ReadonlyArray<string> }> = [
  {
    goal: "See your net worth",
    lines: ["accounts-list", "net-worth", "monthly-check-in", "net-worth-history"],
  },
  {
    goal: "See what is left over each month",
    lines: ["income-and-spending", "left-over", "breathing-room"],
  },
  { goal: "Understand your income", lines: ["take-home-pay", "pay-rise", "self-assessment"] },
  {
    goal: "See when debts could be paid off",
    lines: ["cards-and-loans", "pay-extra", "overpayment"],
  },
];

/** Every line the index holds, open or not. The page shows `openFeatureGroups`. */
export const ALL_FEATURE_LINES: ReadonlyArray<FeatureLine> = FEATURE_GROUPS.flatMap((g) => g.lines);

/**
 * The groups as the page shows them: a line with its own switch is left out while that switch is
 * closed, or when the build did not read the switches.
 */
export const openFeatureGroups = (): ReadonlyArray<FeatureGroup> =>
  FEATURE_GROUPS.map((group) => ({
    ...group,
    lines: group.lines.filter(
      (line) => (line.isOpen?.() ?? true) && (line.key === undefined || isAreaOpen(line.key)),
    ),
  }));
