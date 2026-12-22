/**
 * "Where to get help with money": the one page that names public bodies and charities, read by web
 * (`/learn/help`) and the phone. Fixed wording (copy guide 7.3, advice policy R3): the same for
 * every reader, never triggered by figures (R4). Adding a name is the owner's; removing a dead or
 * changed entry needs no approval. Every link is opened and read again each quarter, and `foot`
 * says when.
 */
export type MoneyHelpNations =
  | "UK"
  | "England"
  | "Scotland"
  | "Wales"
  | "Northern Ireland"
  | "England, Scotland and Wales"
  | "England, Wales and Northern Ireland";

export interface MoneyHelpEntry {
  /** The link's text: the service, as it names itself. */
  readonly name: string;
  readonly url: string;
  /** What it is and who runs it. */
  readonly line: string;
  /** Where in the UK it covers. */
  readonly nations: MoneyHelpNations;
}

export interface MoneyHelpGroup {
  readonly id: string;
  readonly heading: string;
  /** A gap in the group's cover, said before its entries. */
  readonly lead?: string;
  /** In alphabetical order, so none is featured. */
  readonly entries: ReadonlyArray<MoneyHelpEntry>;
}

const MAPS = "Run by the Money and Pensions Service, which is backed by the government.";
const CITIZENS_ADVICE = "Free online advice on debt and money from the charity Citizens Advice.";

const GROUPS: ReadonlyArray<MoneyHelpGroup> = [
  {
    id: "benefits",
    heading: "Benefits and help with bills",
    entries: [
      {
        name: "Benefits calculator on nidirect",
        url: "https://www.nidirect.gov.uk/articles/benefits-calculator",
        line: "The Northern Ireland government's website, with a free benefits calculator. Another organisation runs the calculator.",
        nations: "Northern Ireland",
      },
      {
        name: "Benefits calculators on GOV.UK",
        url: "https://www.gov.uk/benefits-calculators",
        line: "A UK government page that lists free benefits calculators. Other organisations run the calculators.",
        nations: "England, Scotland and Wales",
      },
      {
        name: "Council Tax Reduction on GOV.UK",
        url: "https://www.gov.uk/apply-council-tax-reduction",
        line: "The UK government's page on applying to a local council for Council Tax Reduction. Northern Ireland has a different scheme.",
        nations: "England, Scotland and Wales",
      },
    ],
  },
  {
    id: "debt",
    heading: "Debt",
    lead: "For Northern Ireland, this group has one entry: the MoneyHelper debt advice locator.",
    entries: [
      {
        name: "Citizens Advice: England",
        url: "https://www.citizensadvice.org.uk/debt-and-money/",
        line: CITIZENS_ADVICE,
        nations: "England",
      },
      {
        name: "Citizens Advice: Scotland",
        url: "https://www.citizensadvice.org.uk/scotland/debt-and-money/",
        line: CITIZENS_ADVICE,
        nations: "Scotland",
      },
      {
        name: "Citizens Advice: Wales",
        url: "https://www.citizensadvice.org.uk/wales/debt-and-money/",
        line: CITIZENS_ADVICE,
        nations: "Wales",
      },
      {
        name: "MoneyHelper debt advice locator",
        url: "https://www.moneyhelper.org.uk/en/money-troubles/dealing-with-debt/debt-advice-locator",
        line: `A search tool for free, confidential debt advice services across the UK. ${MAPS}`,
        nations: "UK",
      },
      {
        name: "National Debtline",
        url: "https://nationaldebtline.org/",
        line: "Free debt advice. Run by the Money Advice Trust, a charity.",
        nations: "England, Scotland and Wales",
      },
    ],
  },
  {
    id: "housing",
    heading: "Housing",
    lead: "The entries here cover England and Northern Ireland. This list has no housing entry for Scotland or Wales.",
    entries: [
      {
        name: "Housing Rights",
        url: "https://www.housingrights.org.uk/housing-advice",
        line: "Free, confidential advice on housing problems in Northern Ireland. Run by Housing Rights, a charity.",
        nations: "Northern Ireland",
      },
      {
        name: "Shelter England",
        url: "https://england.shelter.org.uk/housing_advice",
        line: "Online housing advice from the charity Shelter. Topics include homelessness, private renting, eviction, repairs and tenancy deposits.",
        nations: "England",
      },
    ],
  },
  {
    id: "mental-health",
    heading: "Money and mental health",
    entries: [
      {
        name: "Mental Health & Money Advice",
        url: "https://mentalhealthandmoneyadvice.org/",
        line: "A free website about money and mental health. Run by Mental Health UK, a charity.",
        nations: "UK",
      },
    ],
  },
  {
    id: "pensions-and-tax",
    heading: "Pensions and tax",
    entries: [
      {
        name: "Contact HMRC on GOV.UK",
        url: "https://www.gov.uk/contact-hmrc",
        line: "Contact details by topic for HMRC, the UK government's tax department. Topics include Income Tax, National Insurance and Child Benefit.",
        nations: "UK",
      },
      {
        name: "MoneyHelper: pensions and retirement",
        url: "https://www.moneyhelper.org.uk/en/pensions-and-retirement",
        line: `Free, impartial pension guidance. ${MAPS}`,
        nations: "UK",
      },
    ],
  },
  {
    id: "scams-and-complaints",
    heading: "Scams, complaints and compensation",
    entries: [
      {
        name: "FCA Firm Checker",
        url: "https://www.fca.org.uk/consumers/fca-firm-checker",
        line: "A tool from the Financial Conduct Authority, the UK's financial regulator. It shows whether the regulator has authorised a financial firm.",
        nations: "UK",
      },
      {
        name: "Financial Ombudsman Service",
        url: "https://www.financial-ombudsman.org.uk/",
        line: "A free service set up by Parliament. It looks into complaints about financial businesses.",
        nations: "UK",
      },
      {
        name: "Financial Services Compensation Scheme (FSCS)",
        url: "https://www.fscs.org.uk/",
        line: "A free service set up by the government. It can pay compensation when an authorised financial firm fails.",
        nations: "UK",
      },
      {
        name: "Ofcom: what to do about a scam call, text or message",
        url: "https://www.ofcom.org.uk/phones-and-broadband/scam-calls-and-messages/what-to-do-about-a-scam-call-text-or-message",
        line: "Ofcom is the UK's communications regulator. Its page covers scam calls, texts and messages. It explains 7726, a free number for forwarding scam texts to a mobile provider.",
        nations: "UK",
      },
      {
        name: "Police Scotland: scams and frauds",
        url: "https://www.scotland.police.uk/advice/scams-and-frauds/",
        line: "Scotland's police service. Its page has advice on scams and fraud, and on ways to report them.",
        nations: "Scotland",
      },
      {
        name: "Report Fraud",
        url: "https://www.reportfraud.police.uk/",
        line: "A police service for reporting fraud and cyber crime.",
        nations: "England, Wales and Northern Ireland",
      },
    ],
  },
];

export const MONEY_HELP = {
  /** The page's one name: its h1, the menu row and every link to it. */
  title: "Where to get help with money",
  metaDescription:
    "UK public bodies and charities that give free help with money, listed by topic. Each entry says who runs it and which nations it covers.",
  intro:
    "These public bodies and charities give free help with money in the UK. Each entry says who runs it and which nations it covers.",
  opens: "Each link opens the organisation's own website.",
  groups: GROUPS,
  notice:
    "Flump is not connected to any of these organisations and is not paid to list them. Flump does not check who can get help from them. This list is not advice about your own situation.",
  foot: "Links checked December 2026.",
} as const;
