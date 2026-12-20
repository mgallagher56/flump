/**
 * The money guides at `/learn` (the Learn side of Flump, owner ask 11 December 2026: "guidance on
 * financial education, e.g. good money habits, common pitfalls, understanding mortgages, debt").
 * Pure data with no React, so a server can read it for a sitemap, as `@repo/ui/tools`.
 *
 * Guidance, not advice (docs/compliance/advice-boundary-policy.md): each guide says how something
 * works in the UK in general, with no instruction about the reader's own money (R2), no product
 * or provider named as a suggestion (R3) and the same words for every reader (R4). No judgement of
 * anyone's situation (COPY-GUIDE 2.3): renting, owning, debt and savings are all described as
 * ordinary. A figure that changes with the rules carries the month it was checked (`checked`).
 * The legal and tax wording was signed off by an independent decider (fable-decider, 19 Dec 2026).
 */
import type { ToolSlug } from "../tools/toolCatalog";

export const LEARN_SLUGS = [
  "money-habits",
  "reading-your-payslip",
  "costs-that-build-up",
  "understanding-debt",
  "understanding-mortgages",
  "understanding-savings",
  "understanding-pensions",
] as const;

export type LearnSlug = (typeof LEARN_SLUGS)[number];

/** Picks the guide's tile colour; the same names as `IconTile`'s domains. */
export type LearnDomain = "budget" | "pay" | "debt" | "mortgage" | "savings" | "pension";

/** Names an icon in `learnIcons.ts`; a string so this file stays free of React. */
export type LearnIconName =
  | "list-checks"
  | "file-text"
  | "receipt"
  | "credit-card"
  | "house"
  | "piggy-bank"
  | "sprout";

export interface LearnSection {
  /** The section's anchor on the page. */
  id: string;
  heading: string;
  body: ReadonlyArray<string>;
  /** A plain list after the paragraphs, for side-by-side kinds of a thing. */
  points?: ReadonlyArray<string>;
}

/** A link to a public page that is not ours: GOV.UK only (no provider named, R3). */
export interface LearnExternalLink {
  label: string;
  href: string;
}

export interface LearnGuideEntry {
  slug: LearnSlug;
  /** The guide's one name: the tile title, the h1 and the page title. */
  title: string;
  /** One line: the tile text, the line under the h1 and the meta description. */
  description: string;
  domain: LearnDomain;
  icon: LearnIconName;
  /** The month the rules and figures in the guide were last checked. */
  checked: string;
  sections: ReadonlyArray<LearnSection>;
  /** Public calculators that work with the same ideas, in the catalogue's words. */
  tools: ReadonlyArray<ToolSlug>;
  /** The one fixed MoneyHelper line for the topic (COPY-GUIDE 7.3), the same for every reader. */
  help?: "debt" | "pension";
  links?: ReadonlyArray<LearnExternalLink>;
}

/** The h1 of `/learn` and its page title. */
export const LEARN_INDEX_TITLE = "Money guides";

/** The line under that h1, and the index meta description. */
export const LEARN_INDEX_DESCRIPTION =
  "How everyday money, debt, mortgages, savings and pensions work in the UK, in plain words.";

/** Under every guide and the index: what these pages are and are not (advice boundary R6). */
export const LEARN_NOTICE =
  "General guidance about how these things work in the UK. It is not advice about your own situation.";

/** The heading over a guide's calculators, on web and in the phone app. */
export const LEARN_CALCULATORS_HEADING = "Calculators for this topic";

/** The heading over a guide's GOV.UK links. */
export const LEARN_LINKS_HEADING = "Government services";

/** The notice at the foot of a guide, with the month its rules and figures were checked. */
export const learnGuideNotice = (checked: string) =>
  `${LEARN_NOTICE} Rules and figures checked ${checked}.`;

const ENTRIES: Readonly<Record<LearnSlug, Omit<LearnGuideEntry, "slug">>> = {
  "money-habits": {
    title: "Everyday money habits",
    description:
      "Knowing what comes in and goes out, a regular check-in, bills on time and a buffer for surprises.",
    domain: "budget",
    icon: "list-checks",
    checked: "December 2026",
    sections: [
      {
        id: "in-and-out",
        heading: "What comes in and what goes out",
        body: [
          "Take-home pay is what reaches your account after Income Tax, National Insurance, pension and any student loan are taken off. Bills and spending come out of this figure, not the salary on your contract.",
          "A list of regular bills, with the day each one leaves your account, shows how much of each month's pay is already spoken for.",
          "Bank statements and spending summaries show where the rest goes. One or two months is enough for a picture. It does not need to be exact to the penny.",
        ],
      },
      {
        id: "check-in",
        heading: "A regular money check-in",
        body: [
          "A check-in is a set time, such as the weekend after pay day, to look at balances, bills coming up and anything that changed.",
          "A short look each month means a change, such as a bill going up or a deal ending, shows up early.",
        ],
      },
      {
        id: "bills-on-time",
        heading: "Bills on time",
        body: [
          "Direct Debits and standing orders pay a bill on a set day each month, so it is not forgotten. Many companies let you pick the day, which can be set for after pay day.",
          "A missed payment can bring a late fee, and it can be recorded on your credit file.",
          "When a payment cannot be made, telling the lender or supplier before it is due usually opens up more options, such as a payment plan.",
        ],
      },
      {
        id: "buffer",
        heading: "A buffer for surprises",
        body: [
          "A buffer, sometimes called an emergency fund, is money kept aside for costs nobody plans for. Examples are a boiler repair, a vet bill or a gap between jobs.",
          "Without one, a surprise cost often goes on a credit card or an overdraft, where it is charged interest.",
          "There is no set size. Some people count it in months of essential spending, which Flump calls breathing room. Any amount gives some room.",
          "A buffer is usually kept where it can be reached quickly, such as an easy access savings account.",
        ],
      },
      {
        id: "flexible-spending",
        heading: "Flexible spending",
        body: [
          "Flexible spending is what is left after bills and saving: food out, hobbies, gifts and days out.",
          "Some people set an amount for it each month. Then they know how much is left without tracking every purchase.",
        ],
      },
    ],
    tools: ["uk-pay-rise-take-home-calculator"],
  },
  "reading-your-payslip": {
    title: "Reading your payslip",
    description:
      "What each line on a payslip means: gross pay, tax code, Income Tax, National Insurance, pension and student loan.",
    domain: "pay",
    icon: "file-text",
    checked: "December 2026",
    sections: [
      {
        id: "what-a-payslip-shows",
        heading: "What a payslip shows",
        body: [
          "Employees in the UK have a right to a payslip on or before each pay day. It can be on paper or online.",
          "It shows pay before anything is taken off, the amounts taken off, and what is paid into your account.",
          "When pay depends on hours worked, the payslip also shows the hours being paid for.",
        ],
      },
      {
        id: "gross-and-net",
        heading: "Gross pay and net pay",
        body: [
          "Gross pay is the total earned in the pay period before anything is taken off. It can include overtime, bonuses, commission and holiday pay.",
          "Net pay, or take-home pay, is what is left after the deductions. This is the amount that reaches your bank account.",
        ],
      },
      {
        id: "tax-code",
        heading: "Your tax code",
        body: [
          "A tax code tells your employer how much pay is free of Income Tax. HMRC sets it, and it appears on the payslip.",
          "The most common code is 1257L. The number is the Personal Allowance of £12,570 without its last digit, and L means the standard allowance.",
          "Codes can change, for example with a second job, a company car or tax owed from an earlier year. HMRC usually tells you when a code changes.",
        ],
        points: [
          "W1, M1 or X after the code: an emergency code, often used after starting a new job. Each pay period is taxed on its own.",
          "BR: all pay from this job is taxed at the basic rate, often used for a second job.",
          "0T: no tax-free allowance is given against this pay.",
          "K at the start: deductions are more than the allowance, so extra pay is taxed.",
          "S or C at the start: Scottish or Welsh rates of Income Tax.",
        ],
      },
      {
        id: "income-tax",
        heading: "Income Tax",
        body: [
          "Income Tax is worked out across the tax year, from 6 April to 5 April. Each payslip usually shows the tax for the period and the total so far this year.",
          "Pay above the tax-free allowance is taxed in bands. Scotland has its own bands and rates.",
        ],
      },
      {
        id: "national-insurance",
        heading: "National Insurance",
        body: [
          "Employees pay National Insurance on earnings above a weekly or monthly threshold. Most pay 8% on earnings between set limits and 2% above them.",
          "For most employees, National Insurance is worked out for each pay period on its own, not across the year. It builds the record that counts towards the State Pension.",
          "The payslip often shows a National Insurance category letter. A is the most common.",
        ],
      },
      {
        id: "pension",
        heading: "Pension contributions",
        body: [
          "Workplace pension contributions are usually taken from pay. The employer's contribution is often shown too, even though it is not taken from your pay.",
          "Under a net pay arrangement, the contribution is taken before Income Tax is worked out. Under relief at source, it is taken after tax and the pension adds basic rate relief.",
          "With salary sacrifice, your contract pay is lower and the employer pays the difference into the pension. Less Income Tax and National Insurance is then due.",
        ],
      },
      {
        id: "student-loan",
        heading: "Student loan repayments",
        body: [
          "Student loan repayments are taken through pay once earnings pass the threshold for the plan. The payslip shows the amount for the period.",
          "Plans 1, 2, 4 and 5 take 9% of earnings above their threshold. A Postgraduate Loan takes 6% above its own threshold.",
          "Repayments depend on earnings, not on how much is owed. Someone repaying a plan and a Postgraduate Loan can see two lines.",
        ],
      },
      {
        id: "other-lines",
        heading: "Other lines",
        body: [
          "Some payslips show other deductions, such as a season ticket loan, union fees, charity giving or a court order.",
          "The year-to-date figures add up pay and deductions since 6 April. After the tax year ends, the employer gives a P60 with the totals.",
          "When a figure looks different from usual, payroll or HR can usually explain it. HMRC can check a tax code.",
        ],
      },
    ],
    tools: ["uk-pay-rise-take-home-calculator"],
    links: [
      {
        label: "Read about payslips on GOV.UK",
        href: "https://www.gov.uk/payslips",
      },
      {
        label: "Read about tax codes on GOV.UK",
        href: "https://www.gov.uk/tax-codes",
      },
    ],
  },
  "costs-that-build-up": {
    title: "Costs that build up over time",
    description:
      "How minimum payments, overdrafts, the end of 0% deals, buy now pay later, subscriptions and renewal prices add up.",
    domain: "debt",
    icon: "receipt",
    checked: "December 2026",
    sections: [
      {
        id: "minimum-payments",
        heading: "Minimum payments on credit cards",
        body: [
          "A credit card's minimum payment is usually a small share of the balance plus that month's interest. At the minimum, much of each payment goes on interest, and a balance can take many years to pay off.",
          "Paying more than the minimum each month brings the payoff date forward and lowers the total interest. The debt calculator shows by how much for the balances you enter.",
        ],
      },
      {
        id: "overdrafts",
        heading: "Overdrafts",
        body: [
          "An arranged overdraft is charged interest for each day you are overdrawn. Its yearly rate is shown as an EAR, the equivalent annual rate.",
          "Being overdrawn for most of the month costs more than dipping in for a few days. Interest builds up every day the balance is below zero.",
          "Going past the arranged limit can lead to payments being refused.",
        ],
      },
      {
        id: "zero-percent-deals",
        heading: "When a 0% deal ends",
        body: [
          "A 0% balance transfer or 0% purchase card charges no interest for a set period. A transfer fee is often charged at the start.",
          "When the 0% period ends, any balance left is charged the card's standard rate. The end date is on your statement and in the card agreement.",
        ],
      },
      {
        id: "buy-now-pay-later",
        heading: "Buy now, pay later",
        body: [
          "Buy now, pay later splits a purchase into instalments, often with no interest. A missed instalment can bring a late fee, and it can be recorded on your credit file.",
          "Several plans at once add up. The amount due each month is every instalment added together.",
          "Since 15 July 2026, most of these deals in the UK have come under consumer credit rules. Providers check that the repayments are affordable, and complaints can go to the Financial Ombudsman Service.",
        ],
      },
      {
        id: "subscriptions",
        heading: "Subscriptions and free trials",
        body: [
          "A free trial often becomes a paid subscription unless it is cancelled before the trial ends.",
          "Monthly amounts add up over a year. Example: £9.99 a month is £119.88 a year.",
          "Bank statements and the subscription settings in app stores list what is being paid for each month.",
        ],
      },
      {
        id: "renewal-prices",
        heading: "Prices that change when a deal ends",
        body: [
          "Many contracts, such as broadband, mobile, insurance and energy fixes, move to a different price when the deal ends. The new price is often higher.",
          "The end date is in the contract or the renewal letter. Insurance renewal letters show last year's price beside the new one.",
        ],
      },
    ],
    tools: [
      "uk-debt-snowball-vs-avalanche-calculator",
      "overdraft-cost-and-payoff-calculator",
      "0-percent-balance-transfer-payoff-calculator",
    ],
  },
  "understanding-debt": {
    title: "Understanding debt",
    description:
      "What APR means, how different kinds of borrowing work, what a credit file holds and where to find free help.",
    domain: "debt",
    icon: "credit-card",
    checked: "December 2026",
    sections: [
      {
        id: "apr",
        heading: "What APR means",
        body: [
          "APR, the annual percentage rate, is the yearly cost of borrowing, including interest and most fees you have to pay. It lets you compare loans and cards on the same basis.",
          "The rate in an advert is a representative APR: at least 51% of people accepted are expected to get that rate or a lower one. The rate offered to you can be higher.",
        ],
      },
      {
        id: "kinds-of-borrowing",
        heading: "Kinds of borrowing",
        body: ["Each kind of borrowing works differently:"],
        points: [
          "Credit card: borrow up to a limit and pay at least the minimum each month. If the full balance is paid by the due date, most cards charge no interest on purchases.",
          "Personal loan: a set amount, repaid in equal monthly payments over a set term, usually at a fixed rate.",
          "Overdraft: borrowing from your current account up to an arranged limit, charged interest by the day.",
          "Car finance: hire purchase and personal contract purchase (PCP) spread the cost of a car. With PCP, a larger final payment is due to keep the car at the end.",
          "Buy now, pay later: a purchase split into instalments, often with no interest if every instalment is paid on time.",
          "Payday and short-term loans: in the UK, interest and fees are capped at 0.8% of the amount borrowed a day. The total cost cannot be more than the amount borrowed.",
        ],
      },
      {
        id: "payoff-order",
        heading: "Ways people pay debts off",
        body: [
          "Two common orders for paying extra towards debts are highest rate first and smallest balance first. Total interest and payoff dates differ between the two.",
          "The debt calculator shows both side by side for the balances and rates you enter.",
        ],
      },
      {
        id: "missed-payments",
        heading: "When a payment is missed",
        body: [
          "A missed payment can bring a fee, and it is usually recorded on your credit file, where it stays for six years.",
          "Some bills have more serious consequences if they go unpaid, because they can lead to losing your home, your energy supply or court action. They include rent, mortgage payments, Council Tax, energy bills and court fines. Debt advice services call these priority debts.",
          "Lenders must treat people in financial difficulty fairly. Contacting a lender early usually opens up more options, such as a lower payment for a while.",
        ],
      },
      {
        id: "credit-file",
        heading: "Your credit file",
        body: [
          "Credit reference agencies keep a record of your borrowing and repayments. Lenders read it when you apply for credit.",
          "You have the right to see your own credit file for free, and checking it does not change it. Being on the electoral roll helps lenders confirm your address.",
        ],
      },
      {
        id: "free-help",
        heading: "Help with debt",
        body: [
          "Free, confidential debt advice is available in the UK. A debt adviser can talk through your options, which can include a plan that freezes interest or lowers your payments.",
        ],
      },
    ],
    tools: [
      "uk-debt-snowball-vs-avalanche-calculator",
      "0-percent-balance-transfer-payoff-calculator",
      "uk-student-loan-overpay-or-invest-calculator",
    ],
    help: "debt",
  },
  "understanding-mortgages": {
    title: "Understanding mortgages",
    description:
      "Repayment and interest-only mortgages, fixed and variable rates, what happens when a deal ends, and the costs around a mortgage.",
    domain: "mortgage",
    icon: "house",
    checked: "December 2026",
    sections: [
      {
        id: "repayment-or-interest-only",
        heading: "Repayment and interest-only",
        body: [
          "With a repayment mortgage, each monthly payment covers that month's interest and pays off some of the amount borrowed. At the end of the term, the loan is paid off.",
          "Early on, most of each payment goes on interest. The part that pays off the loan grows over the years.",
          "With an interest-only mortgage, the monthly payment covers the interest only. The full amount borrowed is still owed at the end of the term, so a separate way to repay it is needed.",
        ],
      },
      {
        id: "rate-types",
        heading: "Fixed, tracker and variable rates",
        body: ["A mortgage rate is one of these kinds:"],
        points: [
          "Fixed rate: the rate stays the same for a set period, often 2 or 5 years, so the payment stays the same.",
          "Tracker: the rate follows the Bank of England base rate plus a set margin, so the payment moves when the base rate moves.",
          "Standard variable rate (SVR): the lender's own rate, which the lender can change. Most mortgages move to it when a deal ends.",
          "Discount: a set amount off the lender's standard variable rate for a period.",
        ],
      },
      {
        id: "when-a-deal-ends",
        heading: "When a deal ends",
        body: [
          "When a fixed or tracker deal ends, the mortgage usually moves to the lender's standard variable rate, which is often higher.",
          "Many lenders let you pick a new deal up to about six months before the end date. A new deal with the same lender is a product transfer. Moving to another lender is remortgaging.",
          "The end date is on your mortgage offer and your yearly statement.",
        ],
      },
      {
        id: "loan-to-value",
        heading: "Loan to value",
        body: [
          "Loan to value (LTV) is the mortgage as a share of the home's value. Example: a £180,000 mortgage on a £200,000 home is 90% LTV.",
          "Rates are set in LTV bands, and lower bands usually have lower rates. As the balance falls or the home's value changes, the band can change.",
        ],
      },
      {
        id: "overpayments",
        heading: "Overpayments and early repayment charges",
        body: [
          "Overpaying lowers the balance, so less interest builds up. Depending on the lender, it shortens the term or lowers the monthly payment.",
          "Many fixed and tracker deals allow overpayments of up to 10% of the balance each year. Above the limit, or when leaving a deal early, an early repayment charge (ERC) can apply. The limits are in your mortgage offer.",
        ],
      },
      {
        id: "other-costs",
        heading: "Costs around a mortgage",
        body: ["Besides the deposit, buying with a mortgage can bring:"],
        points: [
          "Lender fees, such as an arrangement or product fee.",
          "A valuation, and a survey if you choose one.",
          "Solicitor or conveyancer fees.",
          "Tax on buying a home: Stamp Duty Land Tax in England and Northern Ireland, Land and Buildings Transaction Tax in Scotland and Land Transaction Tax in Wales.",
          "Buildings insurance, which most lenders make a condition of the mortgage.",
        ],
      },
      {
        id: "payment-worries",
        heading: "If payments become hard",
        body: [
          "Lenders must treat people worried about their mortgage payments fairly and consider ways to help. Examples are a lower payment for a while or a longer term. Talking to the lender early usually opens up more options.",
        ],
      },
    ],
    tools: ["mortgage-overpayment-vs-isa-calculator"],
  },
  "understanding-savings": {
    title: "Understanding savings and interest",
    description:
      "Kinds of savings account, what AER means, inflation, ISAs, tax on interest and how savings are protected.",
    domain: "savings",
    icon: "piggy-bank",
    checked: "December 2026",
    sections: [
      {
        id: "kinds-of-account",
        heading: "Kinds of savings account",
        body: ["Savings accounts differ in when you can take money out:"],
        points: [
          "Easy access: pay in and take out when you like. The rate can change at any time.",
          "Notice: give a set number of days' notice before taking money out.",
          "Fixed term, also called a fixed rate bond: the money stays in for a set time, such as a year, at a fixed rate.",
          "Regular saver: pay in up to a set amount each month, usually for a year.",
        ],
      },
      {
        id: "aer",
        heading: "What AER means",
        body: [
          "AER, the annual equivalent rate, is the interest earned in a year, including interest on interest. It lets accounts that pay interest monthly and yearly be compared on the same basis.",
          "Some rates include a bonus for the first year. After that, the rate falls.",
        ],
      },
      {
        id: "inflation",
        heading: "Interest and inflation",
        body: [
          "Inflation is how fast prices rise. When a savings rate is lower than inflation, the balance still grows, but it buys a little less each year.",
        ],
      },
      {
        id: "isas",
        heading: "ISAs",
        body: [
          "An ISA, an individual savings account, is a savings or investment account where interest and growth are free of UK tax.",
          "Each tax year, from 6 April to 5 April, there is an allowance for how much can be paid in across all your ISAs. In the 2026 to 2027 tax year it is £20,000. Unused allowance does not carry over.",
        ],
      },
      {
        id: "tax-on-interest",
        heading: "Tax on savings interest",
        body: [
          "Outside an ISA, most people can earn some interest each tax year before paying tax on it. The Personal Savings Allowance is £1,000 for basic rate taxpayers and £500 for higher rate taxpayers. Additional rate taxpayers have none.",
        ],
      },
      {
        id: "protection",
        heading: "How savings are protected",
        body: [
          "If a UK bank, building society or credit union fails, the Financial Services Compensation Scheme (FSCS) protects up to £120,000 per person, per banking licence.",
          "Some banks share one licence across several brands. The limit then covers all the brands together.",
        ],
      },
    ],
    tools: [],
  },
  "understanding-pensions": {
    title: "Understanding pensions",
    description:
      "Workplace and personal pensions, tax relief, the State Pension, when a pension can be taken and finding old pensions.",
    domain: "pension",
    icon: "sprout",
    checked: "December 2026",
    sections: [
      {
        id: "workplace-pensions",
        heading: "Workplace pensions",
        body: [
          "Employers must enrol most employees aged 22 up to State Pension age who earn more than £10,000 a year into a workplace pension. You can choose to leave it, which usually means the employer stops paying in too.",
          "The legal minimum is 8% of earnings between set limits. At least 3% of earnings comes from the employer. Some employers pay more.",
        ],
      },
      {
        id: "tax-relief",
        heading: "Tax relief",
        body: [
          "Pension contributions usually get tax relief: money that would have gone in Income Tax goes into the pension instead. Example: for a basic rate taxpayer, £80 paid in becomes £100 in the pension.",
          "How relief is given depends on the scheme. Some take contributions from pay before tax. Others add basic rate relief to the pension, and higher and additional rate taxpayers claim the rest from HMRC.",
        ],
      },
      {
        id: "kinds-of-pension",
        heading: "Defined contribution and defined benefit",
        body: [
          "Most pensions today are defined contribution. The pot is what has been paid in, plus investment growth, minus charges. Its value can go down as well as up.",
          "A defined benefit pension, such as a final salary scheme, pays a set income based on your pay and years in the scheme. Most are in the public sector or older private schemes.",
        ],
      },
      {
        id: "state-pension",
        heading: "The State Pension",
        body: [
          "The full new State Pension usually needs 35 qualifying years on your National Insurance record. With fewer than 10 years, there is usually no State Pension.",
          "Qualifying years come from working, from National Insurance credits, for example while claiming Child Benefit for a child under 12, or from voluntary contributions.",
          "State Pension age is rising from 66 to 67 between 2026 and 2028.",
        ],
      },
      {
        id: "taking-a-pension",
        heading: "When a pension can be taken",
        body: [
          "Workplace and personal pensions can usually be taken from age 55. This rises to 57 from 6 April 2028.",
          "Up to a quarter of a defined contribution pot can usually be taken tax-free. The rest is taxed as income when it is taken.",
        ],
      },
      {
        id: "old-pensions",
        heading: "Finding old pensions",
        body: [
          "Each past job may have left a pension pot. The government's Pension Tracing Service finds contact details for workplace and personal pension schemes.",
        ],
      },
    ],
    tools: [],
    help: "pension",
    links: [
      {
        label: "Check your State Pension forecast on GOV.UK",
        href: "https://www.gov.uk/check-state-pension",
      },
      {
        label: "Find old pension contact details on GOV.UK",
        href: "https://www.gov.uk/find-pension-contact-details",
      },
    ],
  },
};

/** Every guide in display order: the one source for the index, the guide pages and the sitemap. */
export const LEARN_GUIDES: ReadonlyArray<LearnGuideEntry> = LEARN_SLUGS.map((slug) => ({
  slug,
  ...ENTRIES[slug],
}));

export const isLearnSlug = (slug: string | undefined): slug is LearnSlug =>
  !!slug && (LEARN_SLUGS as ReadonlyArray<string>).includes(slug);

export const getLearnGuide = (slug: LearnSlug): LearnGuideEntry => ({ slug, ...ENTRIES[slug] });
