/**
 * Self Assessment's words (E12 S13, plan 9.10d), copied from web's Self Assessment pages so both
 * apps say the same: `TaxContainer`, `TaxSourceContainer`, `TaxHeadline`, `TaxReservePanel`,
 * `PaymentsOnAccountCard`, `TaxSourcesPanel`, `TaxIncomeSectionCard`, `TaxRecordsTable`,
 * `TaxRecordDialog`, `useTaxRecordEditor`, `AddIncomeMenu`, `TaxYearBar`, `tax-labels.ts`,
 * `mtdNotice.ts` and `DELTA_PANEL_COPY`. Web's `selfAssessmentCopyParity.test.tsx` pins each one to
 * web's own. Words only the app needs are marked "Mobile only"; a web link to a page the app does
 * not have says "on the website" after web's own words.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. "Estimate" for
 * what Flump works out; facts only, never advice about tax (advice policy R1). The Making Tax
 * Digital words are the coordinator's approved wording (25 November 2026), unchanged. Every figure
 * and date comes from the engine (`selectSelfAssessmentPage`, `selectSelfAssessmentSource`,
 * `mtdIncomeTaxPosition`); these functions only put them into words.
 */
import type {
  MtdIncomeTaxPosition,
  SelfAssessmentWorkingKey,
  TaperNote,
  TaxSource,
} from "@flump/finance-engine/self-assessment";
import { MTD_INCOME_TAX_GOV_UK_LINKS } from "@flump/finance-engine/self-assessment";
import { formatCurrency } from "@flump/format";

/** Whole pounds, as web's `Money fractionDigits={0}` and its `pounds` formatter: "£2,712". */
const pounds = (value: number) => formatCurrency(value);
const count = new Intl.NumberFormat("en-GB");
const percent = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/** Web's page header (`TaxContainer`). */
export const PAGE = {
  title: "Self Assessment",
  description: "Income outside PAYE, its expenses and an estimated tax bill for each tax year.",
  /** Web's `TaxYearBar` label. */
  taxYear: "Tax year",
  /** Read out while the page loads. Mobile only. */
  loading: "Loading Self Assessment",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show Self Assessment",
} as const;

/** Web's `SelfAssessmentOff`. */
export const OFF = {
  title: "Self Assessment is for income outside PAYE, such as self-employment or rent",
  description: "You can turn it off again in Settings.",
  turnOn: "Turn on Self Assessment",
  failed: "We could not turn on Self Assessment. Try again.",
} as const;

/** Web's empty state when no record has been added in any year. */
export const EMPTY = {
  title: "Add income outside PAYE to see an estimated tax bill",
  description: "Such as self-employment, rent, savings interest or dividends.",
} as const;

/** Web's `AddIncomeMenu`: its button and items. "Copy from last year" is on the website. */
export const ADD_MENU = {
  label: "Add income or expense",
  selfEmployed: "Self-employed income",
  rental: "Rental income",
  savings: "Savings interest or dividends",
  payeExtra: "Bonus or taxable benefit (PAYE)",
  expense: "Expense",
  copyFromLastYearOnWebsite: "Copy from last year on the website",
} as const;

/** Web's `TaxHeadline` hero. */
export const HERO = {
  label: "Estimated bill",
  /** Web's `DELTA_PANEL_COPY.unverifiedBadge`, inside the hero. */
  estimateLabel: "Unverified estimate",
  emptyPrompt:
    "Add income outside PAYE, such as self-employment or rent, to see an estimated tax bill.",
  /** Under the bill when no allowance line applies. */
  subline: "Income Tax and National Insurance on this income",
} as const;

/** Web's `allowanceLine`: which allowance the estimate used in place of the recorded expenses. */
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

/** Web's `ESTIMATE_MISSING_PROMPT`: one prompt per fact the estimate needs. */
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

/** Web's `addableEstimateFact`: the first missing fact a person can add, or null. */
export const addableEstimateFact = (
  missing: ReadonlyArray<string> | null | undefined,
): EstimateMissingFact | null =>
  (missing ?? []).find(
    (m): m is EstimateMissingFact => m === "annualSalary" || m === "selfEmploymentRecords",
  ) ?? null;

/** Web's strip of three under the bill. */
export const STRIP = {
  income: "Income outside PAYE",
  incomeCaption: "Before expenses, this tax year",
  afterExpenses: "Income after expenses",
  noExpenses: "No expenses recorded",
  afterExpensesCaption: "Your income less the expenses you recorded",
  addExpense: "Add an expense",
  billDue: "Bill due",
  billDueWithPayment: "This year's bill and a first payment on account",
  billDuePaid: "Paid to HMRC",
} as const;

/** Web's "How the estimate is worked out" (`TaxReservePanel`). */
export const WORKINGS = {
  /** The button and the sheet it opens share one name, as web's dialog. */
  title: "How the estimate is worked out",
  /** Web's dialog close button's name. */
  close: "Close",
  /**
   * Mobile only (decision 4): the saved salary, never an unsaved field. Web's "Your figures" card
   * takes a salary typed here; the phone changes it in the Pay tab's pay details.
   */
  figuresTitle: "Your figures",
  editSalary: "Edit pay details on the Income tab",
  /** Web's `NotSet` link on the salary line. */
  notSet: "Not set",
  /** Web's hint on its salary field, so the line says which salary it means. */
  salaryHint: "The salary your employer pays through PAYE",
} as const;

/**
 * Mobile only: the saved salary the estimate reads (decision 4), led by web's salary hint so a
 * self-employed person reads it as the PAYE salary, not their own income.
 */
export const savedSalaryLine = (salary: number | null) =>
  salary === null
    ? `${WORKINGS.salaryHint}: not saved. The estimate reads it from your pay details.`
    : `${WORKINGS.salaryHint}: ${pounds(salary)} a year before tax. The estimate reads it from your pay details.`;

/** Web's `Workings for 2026/27` heading. */
export const workingsTitle = (taxYear: string) => `Workings for ${taxYear}`;

/** Web's `WORKING_LABEL`: what each line of the engine's workings is called. */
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

/** Web's `ALLOWANCE_IGNORES_BROUGHT_FORWARD`. */
export const ALLOWANCE_IGNORES_BROUGHT_FORWARD =
  "This estimate uses the £1,000 property allowance, so finance costs brought forward are not used this year.";

/** Web's `roundingSentence`: why the tax lines, each to the pound, miss the figure they lead to. */
export const roundingLine = (linesTotal: number, shown: number) =>
  `Each amount is rounded to the nearest pound, so the tax lines add up to ${pounds(linesTotal)} rather than ${pounds(shown)}.`;

/** Web's repayment line in the workings. */
export const repaymentLine = (repayment: number) =>
  `The mortgage interest credit is more than the tax on your rent, so this estimate expects ${pounds(repayment)} of PAYE tax to be repaid.`;

/** Web's `section24CarriedForward` (the shared UI package). */
export const carriedForwardLine = (amount: number) =>
  `${pounds(amount)} of mortgage interest could not be used this year. It carries forward to next year.`;

/** Web's share line under the workings: read from Accounts, never typed here. */
export const rentalShareLine = (name: string, sharePercent: number) =>
  `${name}. Your share: ${percent.format(sharePercent)}%, from Accounts`;

/** Web's `taperSentence`: the Personal Allowance taper line (copy audit ruling 6). */
export const taperSentence = (note: TaperNote | null): string | null =>
  note === null
    ? null
    : note.kind === "in-band"
      ? `Total income in this estimate is ${pounds(note.totalIncome)}, in the £100,000 to £125,140 band where the Personal Allowance reduces.`
      : `Total income in this estimate is ${pounds(note.totalIncome)}. The Personal Allowance reduces above £100,000.`;

/** Web's `PaymentsOnAccountCard`. */
export const PAYMENT_DATES = {
  title: "Payment dates",
  intro:
    "This estimate assumes HMRC asks for two payments on account, on 31 January and 31 July, because the estimated bill is £1,000 or more.",
  januaryWithPayment: "This year's bill plus the first payment towards next year",
  januaryOnly: "One payment for this year's bill",
  julyPayment: "Second payment on account",
  noJulyTakenAtSource:
    "No July payment, because more than 80% of your tax for the year is taken at source",
  noJulyUnderThreshold: "No July payment, because the estimated bill is under £1,000",
} as const;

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
 * Web's `formatDue`: "2028-01-31" as "31 January 2028", read as a calendar date so no time zone
 * moves the day. A date it cannot read is web's placeholder, never "NaN".
 */
function longDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const month = match ? MONTH_NAMES[Number(match[2]) - 1] : undefined;
  if (!match || !month) {
    return WORKINGS.notSet;
  }
  return `${Number(match[3])} ${month} ${match[1]}`;
}

/** Web's "Due 31 January 2028". */
export const dueOn = (iso: string) => `Due ${longDate(iso)}`;

/** Web's `SOURCE_OPTIONS`: each income source's name, in the order web's select lists them. */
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

/** Web's `TaxSourcesPanel` and `TaxIncomeSectionCard`. */
export const SOURCES = {
  title: "Income sources",
  description: "Your income in this tax year, by where it comes from.",
  amountCaption: "a year, after expenses",
} as const;

/** Web's "1 record", "3 records". */
export const recordCount = (n: number) => `${count.format(n)} ${n === 1 ? "record" : "records"}`;

/** Web's Making Tax Digital notice (`mtdNotice.ts`), unchanged. */
export const MTD_NOTICE_DETAILS_LABEL = "Show details";

export interface MtdNoticeLink {
  label: string;
  href: string;
}

export interface MtdNoticeCopy {
  kind: "over" | "general";
  lead: ReadonlyArray<string>;
  details: ReadonlyArray<string>;
  links: ReadonlyArray<MtdNoticeLink>;
}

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
const taxYearInWords = (taxYear: string): string => {
  const start = Number.parseInt(taxYear, 10);
  return `${start} to ${start + 1}`;
};

/** Web's `mtdNoticeCopy`, word for word. */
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

/** Web's records drawer on the list page. */
export const RECORDS = {
  drawer: "Records",
  emptyDescription: "Add income or an expense and it will appear here.",
} as const;

/** A record's type in words, read with its row: web's screen reader word before the category. */
export const RECORD_TYPE = { income: "Income", expense: "Expense" } as const;

/** Web's `recordTypeCounts`: "3 income, 1 expense", "2 expenses", "4 income". */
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

/** Web's "Other dates (2)". */
export const otherDatesHeading = (n: number) => `Other dates (${count.format(n)})`;
/** Web's "No records for 2026/27". */
export const noRecordsFor = (taxYear: string) => `No records for ${taxYear}`;
/** Web's drawer and table caption on a source page: "Self-employed records for 2026/27". */
export const sourceRecordsFor = (label: string, taxYear: string) =>
  `${label} records for ${taxYear}`;

/** Web's `PER`: how often an amount is paid, after it. A one-off has none. */
export const PER = { "one-off": "", monthly: "a month", annual: "a year" } as const;

/** Web's secondary line's end date: ", until 5 Apr 2027". */
export const untilDate = (date: string) => `, until ${date}`;

/** Web's foot notice: the one standard tax caveat, then the Scottish and rental share sentences. */
const NOTICE = {
  /** Web's `TAX_UNVERIFIED_LEAD` (`DELTA_PANEL_COPY.unverifiedBanner`). */
  unverified:
    "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.",
  /** Web's `SCOTTISH_BANDS_NOTE`. */
  scottish:
    "Uses Scottish rates on salary, self-employed profit and rent. Savings and dividends use UK rates.",
} as const;

/** Web's `RENTAL_SHARE_NOTICE`. "Add the property in Accounts" opens the app's own Accounts. */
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

/** The foot notice's lead, as web's `EstimateNoticeLead` reads. */
export function noticeLead(
  scottish: boolean,
  shareNotice: keyof typeof RENTAL_SHARE_NOTICE | null,
): string {
  const share = shareNotice ? RENTAL_SHARE_NOTICE[shareNotice] : null;
  const parts: Array<string> = [NOTICE.unverified];
  if (scottish) {
    parts.push(NOTICE.scottish);
  }
  if (share) {
    parts.push(`${share.before}${share.link ?? ""}${share.after}`.trim());
  }
  return parts.join(" ");
}

/**
 * Website links for what the app does not have (decisions 6 and 8). Mobile only: web's own names
 * for each, with "on the website".
 */
export const WEBSITE = {
  heading: "On the website",
  allowanceComparison: "Compare expenses with the allowance on the website",
  yearByYear: "Year by year on the website",
  figuresToCheck: "Figures to check on the website",
  deleteYear: (taxYear: string) => `Delete all records for ${taxYear} on the website`,
  linkRecord: "Link this record to an account on the website",
  linkRentalRecords: "Link rental records to their property on the website",
} as const;

/** Web's source page descriptions (`TaxSourceContainer`). */
export const SOURCE_DESCRIPTION: Record<TaxSource, string> = {
  "self-employed": "Income and expenses from working for yourself, for one tax year.",
  rental: "Rent and expenses for the whole property, for one tax year.",
  savings: "Interest, dividends and fees, for one tax year. Fees are not taken off for tax.",
  paye: "Bonuses, taxable benefits and pension contributions on top of your salary.",
};

/** Web's source page strip and buttons. */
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

/** Web's `FREQUENCY_OPTIONS`. */
export const FREQUENCY_OPTIONS = [
  { value: "one-off", label: "One-off" },
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Yearly" },
] as const;

/** Web's type select. */
export const TYPE_OPTIONS = [
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
] as const;

/** Web's `CATEGORY_SHORT_LABEL`: short names for the category list. */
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

/** Web's `categoryShortLabel`: the short name, else the engine's own name. */
export const categoryShortLabel = (category: { id: string; name: string }): string =>
  wordsFor(CATEGORY_SHORT_LABEL, category.id) ?? category.name;

/** Web's `CATEGORY_HINT`: one plain sentence under the category, where one is needed. */
const CATEGORY_HINT = {
  investment_fees:
    "Kept for your records. Fees are not taken off savings interest or dividends for Income Tax.",
  finance_costs_brought_forward:
    "Enter the unused residential finance costs from last year's tax return or calculation.",
} as const;

/** The hint under a category, where it has one. */
export const categoryHint = (id: string): string | undefined => wordsFor(CATEGORY_HINT, id);

/** Web's `TaxRecordDialog` and the delete confirmation in `useTaxRecordEditor`. */
export const RECORD_FORM = {
  addTitle: "Add a record",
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
  add: "Add record",
  nameMissing: "Enter a name for this record.",
  amountMissing: "Enter an amount above £0.",
  dateMissing: "Enter the date of the first payment.",
  unlistedCategory: "Choose a category from the list.",
  deleteRecord: "Delete record",
  deleteMessage: "It will no longer count towards your estimate. This cannot be undone.",
  /** Mobile only: the delete button's words before the confirmation, as the dialog's. */
  delete: "Delete record",
  /** Mobile only: what a failed write says, as the budget sheet's. */
  addFailed: "We could not add that record. Nothing has changed. Try again.",
  saveFailed: "We could not save your changes. Nothing has changed. Try again.",
  deleteFailed: "We could not delete that record. Nothing has changed. Try again.",
  /** Web's `CONFLICT_MESSAGE`. */
  conflict:
    "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
  /** Mobile only: what the page says after a write. */
  saved: "Saved",
  deleted: "Record deleted",
  /** Mobile only: an open record that a fresh read no longer has. Web has no such message. */
  deletedElsewhere: "This record was deleted on another device.",
} as const;

/**
 * A record's receipt: web's `receipt-file.ts` (the hint and the refusals), `TaxRecordDialog` (the
 * receipt part), `taxActions.server.ts` (`receiptUploadError`), `TaxReceiptDialog` (the viewer) and
 * the Plus prompt's receipts sentence. Web's parity test pins each one.
 */
export const RECEIPT = {
  hint: "An image, or a PDF up to 4 MB. We make images smaller before saving.",
  typeError: "Use a PNG, JPEG, WebP or PDF file.",
  nameError: "Use a file with a name of 255 characters or fewer.",
  pdfSizeError: "This PDF is larger than 4 MB. Use a smaller file.",
  imageReadError: "We could not open this image. Try another file.",
  imageSizeError: "We could not make this image small enough. Try another file.",
  preparing: "Getting the file ready.",
  remove: "Remove receipt",
  takePhoto: "Take a photo",
  view: "View receipt",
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
  uploadFailed:
    "We saved the record but not the receipt. Edit the record to add the receipt again.",
  /**
   * Web's Plus prompt for receipts (`PLUS_PROMPT_MESSAGE.receipts`, with web's free allowance of 20):
   * the record saved, the free plan's receipts this tax year are used up. A note, not an error.
   */
  plusNote:
    "We saved the record without the receipt. You have attached 20 receipts this tax year, the most on Flump. Flump Plus has no limit.",
  /** Mobile only: the button that opens the phone's choice of where the receipt comes from. */
  add: "Add receipt",
  /** Mobile only: the choice's other two items (web's file input is one "Upload a file"). */
  choosePhoto: "Choose a photo",
  chooseFile: "Choose a file",
  /** Mobile only: choosing another file in place of the one shown (web removes, then uploads). */
  replace: "Replace",
  /** Mobile only: the phone's camera access is off for Flump. */
  cameraDenied: "Flump cannot use the camera. Turn on camera access for Flump in Settings.",
  /** Mobile only: the viewer's spinner while the stored receipt downloads (web shows its own). */
  gettingReceipt: "Getting the receipt.",
  /** Mobile only: the stored receipt could not be fetched to show it. */
  viewFailed: "We could not open this receipt. Check your connection and try again.",
  /** Mobile only: the share sheet could not open the file. */
  openFailed: "We could not open this file. Try again.",
} as const;

/** Web's viewer title: "Receipt for Flat rent". */
export const receiptTitle = (name: string) => `Receipt for ${name}`;

/** Web's delete title: "Delete Flat rent?". */
export const deleteTitle = (name: string) => `Delete ${name || "this record"}?`;

/** Web's `RECORD_DATE_RANGE_ERROR`, from the first and last supported tax years. */
export const recordDateRangeError = (firstStart: number, lastEnd: number) =>
  `Enter a date between 6 April ${firstStart} and 5 April ${lastEnd}.`;
