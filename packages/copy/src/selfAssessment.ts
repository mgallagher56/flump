/**
 * Self Assessment's words (E12 S13, plan 9.10d), read by web's Self Assessment pages
 * (`TaxContainer`, `TaxSourceContainer`, `features/tax`, the receipt words and the conflict
 * message) and the phone's Self Assessment screens, so one edit here changes both. Words only one
 * app shows say "Web." or "Phone." on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. "Estimate" for
 * what Flump works out; facts only, never advice about tax (advice policy R1). The Making Tax
 * Digital words are the coordinator's approved wording (25 November 2026), unchanged. Every figure
 * and date comes from the engine (`selectSelfAssessmentPage`, `selectSelfAssessmentSource`,
 * `mtdIncomeTaxPosition`); these functions only put them into words.
 */
import type {
  MtdIncomeTaxPosition,
  PaymentsOnAccountReason,
  SelfAssessmentPaymentPlanKind,
  SelfAssessmentPaymentPlans,
  SelfAssessmentWorkingKey,
  TaperNote,
  TaxSource,
} from "@flump/finance-engine/self-assessment";
import { MTD_INCOME_TAX_GOV_UK_LINKS } from "@flump/finance-engine/self-assessment";
import { formatCurrency } from "@flump/format";
import { CONFLICT_MESSAGE } from "./conflict.js";
import { receiptPlusNote } from "./plan.js";

/** Whole pounds: "£2,712". */
const pounds = (value: number) => formatCurrency(value);
const count = new Intl.NumberFormat("en-GB");
const percent = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** The page header. */
export const PAGE = {
  title: "Self Assessment",
  description: "Income outside PAYE, its expenses and an estimated tax bill for each tax year.",
  /** The tax year control's label. */
  taxYear: "Tax year",
  /** Read out while the page loads. Phone. */
  loading: "Loading Self Assessment",
  /** When the page's reads fail. Phone. */
  loadErrorHeading: "We could not show Self Assessment",
} as const;

/** The page before Self Assessment is turned on. */
export const OFF = {
  title: "Self Assessment is for income outside PAYE, such as self-employment or rent",
  description: "You can turn it off again in Settings.",
  turnOn: "Turn on Self Assessment",
  failed: "We could not turn on Self Assessment. Try again.",
} as const;

/** The empty state when no record has been added in any year. */
export const EMPTY = {
  title: "Add income outside PAYE to see an estimated tax bill",
  description: "Such as self-employment, rent, savings interest or dividends.",
} as const;

/** The add menu: its button and items. */
export const ADD_MENU = {
  label: "Add income or expense",
  selfEmployed: "Self-employed income",
  rental: "Rental income",
  savings: "Savings interest or dividends",
  payeExtra: "Bonus or taxable benefit (PAYE)",
  expense: "Expense",
  copyFromLastYear: "Copy from last year",
} as const;

/** The estimated bill at the top of the page. */
export const HERO = {
  label: "Estimated bill",
  /** Phone. The same words as `DELTA_PANEL_COPY.unverifiedBadge` in `@repo/ui`, which web reads. */
  estimateLabel: "Unverified estimate",
  emptyPrompt:
    "Add income outside PAYE, such as self-employment or rent, to see an estimated tax bill.",
  /** Under the bill when no allowance line applies. */
  subline: "Income Tax and National Insurance on this income",
} as const;

/** Which allowance the estimate used in place of the recorded expenses. */
export function allowanceLine(allowances: { trading: boolean; property: boolean }): string | null {
  if (allowances.trading && allowances.property) {
    return "The estimate uses the trading and property allowances, which are more than the expenses you recorded.";
  }
  if (allowances.trading) {
    return "The estimate uses the trading allowance, which is more than the expenses you recorded.";
  }
  if (allowances.property) {
    return "The estimate uses the property allowance, which is more than the expenses you recorded.";
  }
  return null;
}

/** One prompt per fact the estimate needs. */
export const ESTIMATE_MISSING_PROMPT = {
  annualSalary: {
    prompt:
      "Add your salary to see an estimated tax bill. It decides the tax band your other income falls in.",
    actionLabel: "Add salary",
  },
  selfEmploymentRecords: {
    prompt: "Add your self-employed income for this tax year to see an estimated tax bill.",
    actionLabel: "Add self-employed income",
  },
} as const;

export type EstimateMissingFact = keyof typeof ESTIMATE_MISSING_PROMPT;

/** The first missing fact a person can add, or null. */
export const addableEstimateFact = (
  missing: ReadonlyArray<string> | null | undefined,
): EstimateMissingFact | null =>
  (missing ?? []).find(
    (m): m is EstimateMissingFact => m === "annualSalary" || m === "selfEmploymentRecords",
  ) ?? null;

/** The strip of three under the bill. */
export const STRIP = {
  income: "Income outside PAYE",
  /** Phone. */
  incomeCaption: "Before expenses, this tax year",
  afterExpenses: "Income after expenses",
  noExpenses: "No expenses recorded",
  /** Phone. */
  afterExpensesCaption: "Your income less the expenses you recorded",
  addExpense: "Add an expense",
  /** Phone. */
  billDue: "Bill due",
  /** Phone. */
  billDueWithPayment: "This year's bill and a first payment on account",
  /** Phone. */
  billDuePaid: "Paid to HMRC",
} as const;

/** "How the estimate is worked out". */
export const WORKINGS = {
  /** The button and the dialog or sheet it opens share one name. */
  title: "How the estimate is worked out",
  /** Phone. The close button's name; web's dialog names its own. */
  close: "Close",
  /**
   * Phone (decision 4): the saved salary, never an unsaved field. Web takes a salary typed in the
   * dialog; the phone changes it in the Pay tab's pay details.
   */
  figuresTitle: "Your figures",
  editSalary: "Edit pay details on the Income tab",
  /** Phone. The salary line's link, and a date that cannot be read. */
  notSet: "Not set",
  /** Phone. Which salary the saved salary line means. */
  salaryHint: "The salary your employer pays through PAYE",
} as const;

/**
 * Phone: the saved salary the estimate reads (decision 4), led by the salary hint so a
 * self-employed person reads it as the PAYE salary, not their own income.
 */
export const savedSalaryLine = (salary: number | null) =>
  salary === null
    ? `${WORKINGS.salaryHint}: not saved. The estimate reads it from your pay details.`
    : `${WORKINGS.salaryHint}: ${pounds(salary)} a year before tax. The estimate reads it from your pay details.`;

/** The workings' heading. */
export const workingsTitle = (taxYear: string) => `Workings for ${taxYear}`;

/** What each line of the engine's workings is called. */
export const WORKING_LABEL: Record<SelfAssessmentWorkingKey, string> = {
  salary: "Salary through PAYE",
  selfEmployedProfit: "Self-employed profit",
  rentalProfitShare: "Your share of rental profit, before mortgage interest",
  savingsAndDividends: "Savings interest and dividends",
  totalIncome: "Total income",
  personalAllowance: "Personal Allowance",
  taxableIncome: "Taxable income",
  salaryTax: "Income Tax on salary",
  selfEmployedTax: "Income Tax on self-employed profit",
  allowanceTaperTax: "Income Tax from Personal Allowance lost to savings and dividends",
  class4: "National Insurance on self-employed profit (Class 4)",
  rentalTax: "Tax on rental profit",
  section24Credit: "Tax credit for mortgage interest (Section 24)",
  savingsTax: "Tax on savings interest above the Personal Savings Allowance",
  dividendTax: "Dividend tax",
  taxForYear: "Income Tax and Class 4 National Insurance for the year",
  payeTaken: "Tax taken through PAYE (estimate)",
  bill: "Estimated tax bill",
};

/** The property allowance route cannot use finance costs, including any brought forward. */
export const ALLOWANCE_IGNORES_BROUGHT_FORWARD =
  "This estimate uses the £1,000 property allowance, so finance costs brought forward are not used this year.";

/** Why the tax lines, each to the pound, miss the figure they lead to. */
export const roundingLine = (linesTotal: number, shown: number) =>
  `Each amount is rounded to the nearest pound, so the tax lines add up to ${pounds(linesTotal)} rather than ${pounds(shown)}.`;

/** The workings' repayment line. */
export const repaymentLine = (repayment: number) =>
  `The mortgage interest credit is more than the tax on your rent, so this estimate expects ${pounds(repayment)} of PAYE tax to be repaid.`;

/** Phone. The same words as `section24CarriedForward` in `@repo/ui`, which web reads. */
export const carriedForwardLine = (amount: number) =>
  `${pounds(amount)} of mortgage interest could not be used this year. It carries forward to next year.`;

/** Phone. The share line under the workings: read from Accounts, never typed here. */
export const rentalShareLine = (name: string, sharePercent: number) =>
  `${name}. Your share: ${percent.format(sharePercent)}%, from Accounts`;

/** The Personal Allowance taper line (copy audit ruling 6). */
export const taperSentence = (note: TaperNote | null): string | null =>
  note === null
    ? null
    : note.kind === "in-band"
      ? `Total income in this estimate is ${pounds(note.totalIncome)}, in the £100,000 to £125,140 band where the Personal Allowance reduces.`
      : `Total income in this estimate is ${pounds(note.totalIncome)}. The Personal Allowance reduces above £100,000.`;

/** The payment dates. */
export const PAYMENT_DATES = {
  title: "Payment dates",
  januaryWithPayment: "This year's bill plus the first payment towards next year",
  januaryOnlyNothingAhead: "One payment for this year's bill, with nothing towards next year",
  julyPayment: "Second payment on account",
  /** Names the choice between the two plans for a screen reader. */
  choice: "How the bill is paid",
} as const;

const PLAN_LABEL: Record<SelfAssessmentPaymentPlanKind, string> = {
  paymentsOnAccount: "Payments on account",
  allAtOnce: "All at once",
};

/** A plan's name, marked when it is the one the estimate expects. */
export const paymentPlanLabel = (
  plan: SelfAssessmentPaymentPlanKind,
  expected: SelfAssessmentPaymentPlanKind,
) => (plan === expected ? `${PLAN_LABEL[plan]} (expected)` : PLAN_LABEL[plan]);

function expectedReason(reason: PaymentsOnAccountReason, threshold: string): string {
  switch (reason) {
    case "due":
      return `HMRC usually asks for payments on account when the bill is ${threshold} or more, so this estimate expects them.`;
    case "bill-under-threshold":
      return `HMRC does not usually ask for payments on account when the bill is under ${threshold}, so this estimate expects one payment.`;
    case "mostly-taken-at-source":
      return "HMRC does not usually ask for payments on account when more than 80% of your tax for the year is taken at source, so this estimate expects one payment.";
  }
}

/**
 * Why the estimate expects the plan it does. Under "All at once" when payments on account are
 * expected, when HMRC asks for them, so the choice does not read as a way out of them.
 */
export const paymentPlanReason = (
  shown: SelfAssessmentPaymentPlanKind,
  {
    expected,
    reason,
    threshold,
  }: Pick<SelfAssessmentPaymentPlans, "expected" | "reason" | "threshold">,
) =>
  shown === "allAtOnce" && expected === "paymentsOnAccount"
    ? `HMRC asks for payments on account when the bill is ${pounds(threshold)} or more and 80% or less of your tax for the year was taken at source.`
    : expectedReason(reason, pounds(threshold));

/** The January amounts take it that nothing was paid on account towards this year. */
export const noPaymentsMadeLine = (taxYear: string) =>
  `Assumes you made no payments on account for ${taxYear}.`;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * "2028-01-31" as "31 January 2028", read as a calendar date so no time zone moves the day. A date
 * it cannot read is "Not set", never "NaN".
 */
export function longDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const month = match ? MONTH_NAMES[Number(match[2]) - 1] : undefined;
  if (!match || !month) {
    return WORKINGS.notSet;
  }
  return `${Number(match[3])} ${month} ${match[1]}`;
}

/** "Due 31 January 2028". */
export const dueOn = (iso: string) => `Due ${longDate(iso)}`;

/** Each income source's name, in the order the select lists them. */
export const SOURCE_OPTIONS: ReadonlyArray<{ value: TaxSource; label: string }> = [
  { value: "paye", label: "Employment (PAYE)" },
  { value: "rental", label: "Rental property" },
  { value: "self-employed", label: "Self-employed" },
  { value: "savings", label: "Savings and dividends" },
];

export const SOURCE_LABEL: Record<TaxSource, string> = {
  paye: "Employment (PAYE)",
  rental: "Rental property",
  "self-employed": "Self-employed",
  savings: "Savings and dividends",
};

/** The income sources list. */
export const SOURCES = {
  title: "Income sources",
  /** Phone. */
  description: "Your income in this tax year, by where it comes from.",
  amountCaption: "a year, after expenses",
} as const;

/** "1 record", "3 records". */
export const recordCount = (n: number) => `${count.format(n)} ${n === 1 ? "record" : "records"}`;

/** The Making Tax Digital for Income Tax notice (E28 slice A3). */
export const MTD_NOTICE_DETAILS_LABEL = "Show details";

export interface MtdNoticeLink {
  label: string;
  href: string;
}

export interface MtdNoticeCopy {
  kind: "over" | "general";
  /** Always visible, as one short paragraph. */
  lead: ReadonlyArray<string>;
  /** Behind a closed "Show details" section. Empty for the general line. */
  details: ReadonlyArray<string>;
  /** In the details when there are some, else after the lead. */
  links: ReadonlyArray<MtdNoticeLink>;
}

/**
 * Keeps the line to guidance: HMRC decides from the return, not Flump.
 * Confirmed by fable-decider on 2026-11-25 against GOV.UK and SI 2026/336 regulation 26.
 */
const MTD_HMRC_DECIDES =
  "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.";

const CHECK_LINK: MtdNoticeLink = {
  label: "Check if you need to use it on GOV.UK",
  href: MTD_INCOME_TAX_GOV_UK_LINKS.check,
};
const SIGN_UP_LINK: MtdNoticeLink = {
  label: "Sign up on GOV.UK",
  href: MTD_INCOME_TAX_GOV_UK_LINKS.signUp,
};

/** "2026-04-06" to "6 April 2026". Every MTD start date is 6 April. */
const startDateInWords = (iso: string): string => `6 April ${iso.slice(0, 4)}`;

/** "2025/26" to "2025 to 2026". */
export const taxYearInWords = (taxYear: string): string => {
  const start = Number.parseInt(taxYear, 10);
  return `${start} to ${start + 1}`;
};

/**
 * Wording approved by the coordinator at the owner's delegation, 25 November 2026. The test is
 * strictly more than the threshold (SI 2026/336 regulations 22 and 23), so the words say "over".
 */
export function mtdNoticeCopy(position: MtdIncomeTaxPosition): MtdNoticeCopy | null {
  if (position.kind === "none") {
    return null;
  }
  if (position.kind === "unknown") {
    return {
      kind: "general",
      lead: [
        "Making Tax Digital for Income Tax asks some self-employed people and landlords to keep digital records and send quarterly updates through software.",
        "Flump does not send anything to HMRC.",
      ],
      details: [],
      links: [CHECK_LINK],
    };
  }
  const { threshold } = position.check;
  const figure = pounds(threshold.thresholdGbp);
  const startDate = startDateInWords(threshold.startDate);
  return {
    kind: "over",
    lead: [
      `The self-employed and property income you recorded for the ${taxYearInWords(threshold.measuredTaxYear)} tax year, before expenses, is over ${figure}.`,
      `Making Tax Digital for Income Tax may apply to you from ${startDate}.`,
    ],
    details: [
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      `From ${startDate}, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.`,
      MTD_HMRC_DECIDES,
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ],
    links: [CHECK_LINK, SIGN_UP_LINK],
  };
}

/** The records on the list page. */
export const RECORDS = {
  drawer: "Records",
  emptyDescription: "Add income or an expense and it will appear here.",
} as const;

/** The list's search and type filter. */
export const RECORD_SEARCH = {
  label: "Search records",
  placeholder: "Filter by name or category",
  type: "Type",
  allTypes: "Income and expenses",
  income: "Income",
  expenses: "Expenses",
  noMatch: "No records match these filters.",
} as const;

/** The list's filter for the expenses still without a receipt. */
export const RECEIPT_FILTER = {
  label: "Receipts",
  all: "With or without a receipt",
  missing: "Expenses with no receipt",
  /** Phone. The filter's other choice, beside `missing`. */
  allRecords: "All records",
  /** Phone. Every expense has a receipt while the filter is on. */
  none: "Every expense here has a receipt.",
} as const;

/** Phone: the rest of a long list, "Show all 14 records", then "Show fewer records". */
export const showAllRecords = (n: number) => `Show all ${count.format(n)} records`;
export const SHOW_FEWER_RECORDS = "Show fewer records";

/** A record's type in words, read with its row before the category. */
export const RECORD_TYPE = { income: "Income", expense: "Expense" } as const;

/** "3 income, 1 expense", "2 expenses", "4 income". */
export const recordTypeCounts = (records: ReadonlyArray<{ type: "income" | "expense" }>) => {
  const income = records.filter((r) => r.type === "income").length;
  const expenses = records.length - income;
  return [
    income > 0 ? `${count.format(income)} income` : null,
    expenses > 0 ? `${count.format(expenses)} ${expenses === 1 ? "expense" : "expenses"}` : null,
  ]
    .filter((part) => part !== null)
    .join(", ");
};

/** "Other dates (2)". */
export const otherDatesHeading = (n: number) => `Other dates (${count.format(n)})`;
/** "No records for 2026/27". */
export const noRecordsFor = (taxYear: string) => `No records for ${taxYear}`;
/** The table caption on a source page: "Self-employed records for 2026/27". */
export const sourceRecordsFor = (label: string, taxYear: string) =>
  `${label} records for ${taxYear}`;

/** How often an amount is paid, after it. A one-off has none. */
export const PER = { "one-off": "", monthly: "a month", annual: "a year" } as const;

/** Before a record's end date. */
export const UNTIL = ", until ";
/** The secondary line's end date: ", until 5 Apr 2027". */
export const untilDate = (date: string) => `${UNTIL}${date}`;

/**
 * Phone. The same words as `DELTA_PANEL_COPY.unverifiedBanner` in `@repo/ui`, which web reads.
 */
const UNVERIFIED_NOTICE =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";

/**
 * SA-3: a plain fact for a Scottish taxpayer, folded into the page's one notice. Since owner
 * decision 7 (audit slice 7) the estimate uses Scottish rates on non-savings income only.
 */
export const SCOTTISH_BANDS_NOTE =
  "Uses Scottish rates on salary, self-employed profit and rent. Savings and dividends use UK rates.";

/**
 * Why unlinked rental records are counted in full (owner decision 6). `link` is the part of the
 * sentence that opens Accounts.
 */
export const RENTAL_SHARE_NOTICE = {
  "no-rental-property": {
    before: "Rental records are counted in full. ",
    link: "Add the property in Accounts",
    after: " to set your share.",
  },
  "shares-differ": {
    before:
      "Your rental properties have different shares. Link each rental record to its property so the right share is used.",
    link: null,
    after: "",
  },
} as const;

/**
 * The share notice's words, around its link. With `years` it is about those tax years and not the
 * one the page shows, so it names them (`fable-decider`, 22 December 2026, the tax pot).
 */
export function rentalShareWords(
  notice: keyof typeof RENTAL_SHARE_NOTICE,
  years: ReadonlyArray<string> = [],
): { before: string; link: string | null; after: string } {
  const words = RENTAL_SHARE_NOTICE[notice];
  if (years.length === 0) {
    return words;
  }
  const named = `the ${years.map(taxYearInWords).join(" and ")} tax ${years.length === 1 ? "year" : "years"}`;
  return {
    ...words,
    before:
      notice === "no-rental-property"
        ? `Rental records for ${named} are counted in full. `
        : `Your rental properties have different shares. Link each rental record for ${named} to its property so the right share is used.`,
  };
}

/** Phone. The foot notice's lead; web builds its own around the estimate badge. */
export function noticeLead(
  scottish: boolean,
  shareNotice: keyof typeof RENTAL_SHARE_NOTICE | null,
  shareYears: ReadonlyArray<string> = [],
): string {
  const share = shareNotice ? rentalShareWords(shareNotice, shareYears) : null;
  const parts: Array<string> = [UNVERIFIED_NOTICE];
  if (scottish) {
    parts.push(SCOTTISH_BANDS_NOTE);
  }
  if (share) {
    parts.push(`${share.before}${share.link ?? ""}${share.after}`.trim());
  }
  return parts.join(" ");
}

/** "Delete all records for 2025/26". */
export const deleteAllRecordsFor = (taxYear: string) => `Delete all records for ${taxYear}`;

/** What each source page says under its title. */
export const SOURCE_DESCRIPTION: Record<TaxSource, string> = {
  "self-employed": "Income and expenses from working for yourself, for one tax year.",
  rental:
    "Rent and expenses for the whole property, for one tax year. Flump counts your share, set on the property or mortgage account in Accounts.",
  savings: "Interest, dividends and fees, for one tax year. Fees are not taken off for tax.",
  paye: "Bonuses, taxable benefits and pension contributions on top of your salary.",
};

/** The source page's strip and buttons. */
export const SOURCE_PAGE = {
  income: "Income",
  expenses: "Expenses",
  noExpenses: "No expenses recorded",
  wholeProperty: "Whole property, this tax year",
  thisYear: "This tax year",
  records: "Records",
  addIncome: "Add income",
  addExpense: "Add expense",
  workLogAndInvoicing: "Work log and invoicing",
} as const;

/** How often a record is paid. */
export const FREQUENCY_OPTIONS = [
  { value: "one-off", label: "One-off" },
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Yearly" },
] as const;

/** The type select. */
export const TYPE_OPTIONS = [
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
] as const;

/**
 * Short names for the category list, so no option truncates at 375px (R2-8). The saved value is
 * still the category id; finance-engine keeps the long HMRC-style names.
 */
export const CATEGORY_SHORT_LABEL = {
  rental_income: "Rental income",
  rent_rates_insurance: "Rent, rates and insurance",
  legal_management_fees: "Legal and management fees",
  repairs_maintenance: "Repairs and maintenance",
  replace_domestic_items: "Replacing household items",
  services_costs: "Services provided",
  mortgage_interest: "Mortgage interest",
  finance_costs_brought_forward: "Interest brought forward",
  self_employed_income: "Business income",
  office_costs: "Office, phone and internet",
  travel_costs: "Vehicle and travel",
  clothing_costs: "Uniforms and workwear",
  staff_costs: "Staff and subcontractors",
  premises_costs: "Premises expenses",
  legal_finance_fees: "Accountant, legal and bank fees",
  advertising_marketing: "Advertising and website",
  stock_raw_materials: "Stock and materials",
  other_expenses: "Other business expenses",
  paye_salary: "Salary",
  paye_bonus: "Bonus and overtime",
  paye_benefit: "Taxable benefits (P11D)",
  paye_pension: "Pension contributions",
  savings_interest: "Savings interest",
  dividend_income: "Dividends",
  isa_interest: "ISA interest (tax-free)",
  investment_fees: "Investment fees",
} as const;

/** The words for a category id in one of the lists above, or undefined. */
const wordsFor = (list: Readonly<Record<string, string>>, id: string): string | undefined =>
  Object.entries(list).find(([key]) => key === id)?.[1];

/** The short name, else the engine's own name. */
export const categoryShortLabel = (category: { id: string; name: string }): string =>
  wordsFor(CATEGORY_SHORT_LABEL, category.id) ?? category.name;

/** One plain sentence under the category, where one is needed. */
export const CATEGORY_HINT = {
  investment_fees:
    "Kept for your records. Fees are not taken off savings interest or dividends for Income Tax.",
  finance_costs_brought_forward:
    "Enter the unused residential finance costs from last year's tax return or calculation.",
} as const;

/** The hint under a category, where it has one. */
export const categoryHint = (id: string): string | undefined => wordsFor(CATEGORY_HINT, id);

/** The record form and the delete confirmation. */
export const RECORD_FORM = {
  /** Titles the form while adding and names its button, as the buttons that open it say. */
  addType: { income: "Add income", expense: "Add expense" },
  editTitle: "Edit record",
  description:
    "Income or an expense for one of your income sources. Regular records repeat until their end date.",
  name: "Name",
  namePlaceholder: "For example, flat rent",
  amount: "Amount",
  perPayment: "Per payment",
  frequency: "How often",
  date: "Date",
  firstPayment: "First payment",
  endDate: "End date (optional)",
  endDateHint: "Leave empty if it carries on.",
  source: "Income source",
  type: "Type",
  linkedAccount: "Linked account",
  linkedRentalHint: "The property or mortgage this record is for. Its share on Accounts is used.",
  linkedSavingsHint: "The account this income comes from.",
  notLinked: "Not linked",
  unnamedAccount: "Unnamed account",
  receipt: "Receipt (optional)",
  categoryAndNotes: "Category and notes",
  category: "Category",
  chooseCategory: "Choose a category",
  notes: "Notes (optional)",
  cancel: "Cancel",
  save: "Save changes",
  /** Saves the new record and keeps the form open for the next one. */
  addAnother: "Add and start another",
  nameMissing: "Enter a name for this record.",
  amountMissing: "Enter an amount above £0.",
  dateMissing: "Enter the date of the first payment.",
  unlistedCategory: "Choose a category from the list.",
  deleteRecord: "Delete record",
  deleteMessage: "It will no longer count towards your estimate. This cannot be undone.",
  /** Phone. The delete button's words before the confirmation, as the dialog's. */
  delete: "Delete record",
  /** Phone. What a failed write says, as the budget sheet's. */
  addFailed: "We could not add that record. Nothing has changed. Try again.",
  /** A worked-out figure whose earlier add landed, its answer lost, and cannot be carried on from. */
  alreadyAdded: "An earlier try did add this figure. Check its amount in your records.",
  /** Web. As the account form's: an add whose answer was lost had landed, and this form cannot carry on from it. */
  savedEarlier:
    "An earlier save did go through after all, so we have not saved this one. Close this form and check your records before you add or change anything. What you typed here will not be kept.",
  /** Phone. */
  saveFailed: "We could not save your changes. Nothing has changed. Try again.",
  /** Phone. */
  deleteFailed: "We could not delete that record. Nothing has changed. Try again.",
  conflict: CONFLICT_MESSAGE,
  /** Phone. What the page says after a write. */
  saved: "Saved",
  /** Phone. */
  deleted: "Record deleted",
  /** Phone. An open record that a fresh read no longer has. */
  deletedElsewhere: "This record was deleted on another device.",
} as const;

/** A record's receipt: the hint, the refusals, the upload failures and the viewer. */
export const RECEIPT = {
  hint: "An image, or a PDF up to 4 MB. We make images smaller before saving.",
  typeError: "Use a PNG, JPEG, WebP or PDF file.",
  nameError: "Use a file with a name of 255 characters or fewer.",
  pdfSizeError: "This PDF is larger than 4 MB. Use a smaller file.",
  imageSourceSizeError: "This image is larger than 40 MB. Use a smaller file.",
  imageReadError: "We could not open this image. Try another file.",
  imageSizeError: "We could not make this image small enough. Try another file.",
  preparing: "Getting the file ready.",
  remove: "Remove receipt",
  upload: "Upload a file",
  takePhoto: "Take a photo",
  chooseFromDrive: "Choose from Google Drive",
  openInDrive: "Open in Google Drive",
  driveLoadError: "We could not open Google Drive. Try again, or upload a file.",
  drivePopupClosedError:
    "The Google window closed before you gave access. Try again, or upload a file.",
  drivePopupBlockedError:
    "We could not open the Google window. Allow pop-ups for Flump, then try again.",
  drivePermissionError:
    "Flump needs your permission to open the file you choose. Try again and allow access, or upload a file.",
  driveDownloadError: "We could not copy this file from Google Drive. Try again, or upload a file.",
  view: "View receipt",
  /** After a record's category, in the list: "Repairs and maintenance, with receipt". */
  attached: ", with receipt",
  pdfTile: "PDF document",
  noPreview: "No preview for this file",
  open: "Open",
  close: "Close",
  uploadTooLarge:
    "We saved the record but not the receipt, because the file is too large. Try a smaller file.",
  uploadAllowanceFull:
    "We saved the record but not the receipt, because this file would take you past your receipt space. Remove a receipt you no longer need, then try again.",
  uploadUnreadable:
    "We saved the record but not the receipt, because we could not read the file. Try a PNG, JPEG, WebP or PDF file.",
  uploadConflict:
    "We saved the record, but it changed while its receipt was on the way. Open it to check whether the receipt is there.",
  /** Taking a saved receipt off failed, for a record that did save. */
  removeFailed: "We saved the record but could not remove its receipt. Try again.",
  uploadFailed:
    "We saved the record but not the receipt. Edit the record to add the receipt again.",
  /** Phone. With the free allowance of 20, which web's `plusCopy.test.ts` pins to web's own. */
  plusNote: receiptPlusNote(20),
  /** Phone. The button that opens the choice of where the receipt comes from. */
  add: "Add receipt",
  /** Phone. The choice's other two items. */
  choosePhoto: "Choose a photo",
  /** Phone. */
  chooseFile: "Choose a file",
  /** Phone. Choosing another file in place of the one shown. */
  replace: "Replace",
  /** Phone. Camera access is off for Flump. */
  cameraDenied: "Flump cannot use the camera. Turn on camera access for Flump in Settings.",
  /** Phone. The viewer's spinner while the stored receipt downloads. */
  gettingReceipt: "Getting the receipt.",
  /** Phone. The stored receipt could not be fetched to show it. */
  viewFailed: "We could not open this receipt. Check your connection and try again.",
  /** Phone. The share sheet could not open the file. */
  openFailed: "We could not open this file. Try again.",
} as const;

export const TAX_FORM_OPENING = "Opening. This can take a moment on a slow connection.";

/** Web. A form's own code did not arrive, so the press opened nothing. */
export const TAX_FORM_NOT_OPENED = {
  title: "We could not open this form",
  description: "Check your connection and try again.",
} as const;

/** The viewer title: "Receipt for Flat rent". */
export const receiptTitle = (name: string) => `Receipt for ${name}`;

/** After "Add and start another". */
export const addedAnotherLine = (name: string) => `${name} added. Add the next record.`;

/** The delete title: "Delete Flat rent?". */
export const deleteTitle = (name: string) => `Delete ${name || "this record"}?`;

/** A date outside the supported years, from the first and last supported tax years. */
export const recordDateRangeError = (firstStart: number, lastEnd: number) =>
  `Enter a date between 6 April ${firstStart} and 5 April ${lastEnd}.`;
