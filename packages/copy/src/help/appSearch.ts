import type { HelpTopicKey } from "./article.js";

/** The words of the search inside the apps. */
export const APP_SEARCH = {
  title: "Search",
  label: "Search pages and help",
  cancel: "Cancel",
  clear: "Clear search",
  recent: "Recent pages",
  first: "Help to start with",
  goTo: "Go to",
  help: "Help",
  guides: "Money guides",
  nothing: (typed: string) => `Nothing matches “${typed}”`,
  nothingLine: "Try a shorter word, or look through the help topics.",
  topics: "Topics",
  missingTitle: "Should Flump have this?",
  missingLine: "We never see what you search for. Send it to us only if you want to.",
  missingAction: "Tell us what you were looking for",
  /** The start of the message, which the person can change before sending. */
  missingMessage: (typed: string) => `I searched for “${typed}” and found nothing.`,
  open: (title: string) => `Open ${title}`,
  back: "Back to results",
  keys: "Use the up and down arrows to move. Press Enter to open.",
  /** Read out as the results change. */
  found: (count: number) =>
    count === 0 ? "Nothing found" : count === 1 ? "1 result" : `${count} results`,
} as const;

/** A help answer shown inside the apps. */
export const APP_HELP = {
  steps: "Steps",
  fullArticle: "Read the full article on our website",
  questions: "Common questions",
  related: "Related help",
} as const;

/** The articles the search shows before anything is typed. */
export const FIRST_ARTICLES: ReadonlyArray<string> = [
  "do-your-monthly-check-in",
  "add-a-bill",
  "add-an-account",
];

/** Everyday words for each page, by the key both apps' menus use. Search reads them and nothing shows them. */
export const PAGE_WORDS: Readonly<Record<string, string>> = {
  home: "start overview dashboard summary net worth today",
  accounts: "balances bank current account net worth money cash close open add credit card",
  budget:
    "bills subscription spending outgoings expenses costs essentials breathing room emergency fund rainy day left over",
  yearPlan: "months ahead calendar yearly bills christmas",
  plans: "what if scenario move house have a child new job change pay",
  splitCosts: "share split friends trip holiday who owes settle up flatmates",
  takeHome: "pay salary wages earnings tax national insurance payslip job take-home bonus",
  tax: "self assessment tax return hmrc records receipts expenses self-employed",
  invoicing: "invoice clients hours timesheet freelance contractor bill a customer",
  costs: "business expenses receipts outgoings spending",
  dates: "deadline filing accounts confirmation statement corporation tax due",
  moneyIn: "sales revenue turnover earned customers",
  payments: "supplier receipts paid back owed reimburse",
  business: "company sole trader profit limited",
  savings: "goals save isa emergency fund rainy day pot interest deposit",
  pension: "workplace pension sipp contributions employer retirement pot state pension",
  retirement: "retire stop working age later life pension income",
  debt: "credit card loan owe overdraft pay off borrowing interest car finance",
  mortgage: "house home loan overpay remortgage rate fixed term equity property",
  "mortgage-estimates": "borrow afford price deposit stamp duty repayments",
  tools: "calculators work out estimate",
  learn: "guides read understand explain money basics",
  moneyHelp: "debt advice struggling support charity stepchange citizens advice hardship",
  profile: "name birth year picture photo email address details",
  settings: "options change set up",
  imports: "upload import statement csv file review",
  connectAi: "claude chatgpt ai assistant app connection mcp",
  whatYouUse: "features turn on off hide show pages switch",
  preferences: "currency language country amounts",
  phone: "theme dark mode motion hide amounts tab bar widgets notifications reminders",
  security: "password sign out devices sessions passkey sign-in connected apps",
  appLock: "app lock face id touch id fingerprint pin passcode",
  plan: "subscription flump plus cancel billing payment price upgrade",
  household: "partner share together leave couple",
  data: "export download delete account spreadsheet backup reset privacy gdpr",
  checkIn: "monthly update balances month end",
};

/** Each topic's stamp and colour in a list, by the names both apps give them. */
export const TOPIC_LOOK = {
  start: { icon: "list-checks", tone: "teal" },
  accounts: { icon: "scale", tone: "sky" },
  budget: { icon: "wallet", tone: "rose" },
  income: { icon: "banknote", tone: "rose" },
  work: { icon: "clipboard-list", tone: "rose" },
  savings: { icon: "piggy-bank", tone: "sage" },
  debt: { icon: "credit-card", tone: "apricot" },
  ai: { icon: "bot", tone: "teal" },
  you: { icon: "shield-check", tone: "teal" },
} as const satisfies Record<HelpTopicKey, { readonly icon: string; readonly tone: string }>;
