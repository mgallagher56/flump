/**
 * Sourced rules registry (E25-T1, claims E22 follow-up 6 without the GOV.UK drift workflow).
 *
 * Every figure group in every supported tax year has its own GOV.UK / gov.scot / legislation.gov.uk
 * source URL and a verification status. `getUkTaxYearRules` derives `sources` and `unverified`
 * from this registry, so the two can no longer drift apart.
 *
 * Status is about the figure being confirmed against the cited page, not about owner sign-off
 * (that lives in test-vectors/signoff.ts). A figure with status "unverified" carries a note that
 * starts with "UNVERIFIED: ". Evidence trail: packages/finance-engine/docs/tax-sources/*.md.
 *
 * Imports only types, so there is no cycle with uk-tax-year.ts.
 */

import { RULE_SOURCE_LINKS_BUILT } from "./figure-workings-switch.js";
import { PROVISIONAL_UK_TAX_YEARS, SUPPORTED_UK_TAX_YEARS } from "./types.js";
import type { UkProvisionalTaxYear, UkTaxYear } from "./types.js";

export type UkRuleKey =
  | "personalAllowance"
  | "personalAllowanceTaper"
  | "incomeTaxEwni"
  | "incomeTaxScotland"
  | "niClass1"
  | "niClass4"
  | "employerNi"
  | "studentLoan"
  | "savingsAllowance"
  | "dividends"
  | "giftAid"
  | "pensionAnnualAllowance"
  | "isaAllowance"
  | "statePension"
  | "hicbc"
  | "childBenefit"
  | "tradingAllowance"
  | "propertyAllowance"
  | "paymentsOnAccount";

/**
 * "announced": confirmed against the cited page, but the page is an announcement (a Budget
 * document or a department's notice), not law yet. Only provisional years use it.
 */
export type UkRuleStatus = "verified" | "unverified" | "announced";

export interface UkRuleSource {
  /**
   * Primary page. Always https://www.gov.uk/, gov.scot, revenue.scot, gov.wales or legislation.gov.uk,
   * except "" in a bundle that omits rule source links (RULE_SOURCE_LINKS_BUILT).
   */
  url: string;
  /** Further pages the figure group also rests on. */
  additionalUrls?: ReadonlyArray<string>;
  status: UkRuleStatus;
  /**
   * Present exactly when status is not "verified": starts with "UNVERIFIED: " or
   * "ANNOUNCED, NOT YET LAW: ".
   */
  note?: string;
}

export type UkRuleSources = Record<UkRuleKey, UkRuleSource>;

/** Iteration order. Also the order of derived `unverified` notes. */
export const UK_RULE_KEYS: ReadonlyArray<UkRuleKey> = [
  "personalAllowance",
  "personalAllowanceTaper",
  "incomeTaxEwni",
  "incomeTaxScotland",
  "niClass1",
  "niClass4",
  "employerNi",
  "studentLoan",
  "savingsAllowance",
  "dividends",
  "giftAid",
  "pensionAnnualAllowance",
  "isaAllowance",
  "statePension",
  "hicbc",
  "childBenefit",
  "tradingAllowance",
  "propertyAllowance",
  "paymentsOnAccount",
];

const INCOME_TAX_PAST = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past"
  : "";
const INCOME_TAX_RATES = RULE_SOURCE_LINKS_BUILT ? "https://www.gov.uk/income-tax-rates" : "";
const NIC_RATES = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions"
  : "";
const ADJUSTED_NET_INCOME = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/guidance/adjusted-net-income"
  : "";
const TAX_ON_DIVIDENDS = RULE_SOURCE_LINKS_BUILT ? "https://www.gov.uk/tax-on-dividends" : "";
// Read 2026-11-14: "up to GBP1,000 each tax year" for property or trading income; current guidance, no year named.
const TRADING_PROPERTY_ALLOWANCES = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income"
  : "";
// Read 2026-11-14: no payments on account when the last bill was less than GBP1,000 or more than 80% of the
// tax owed was already deducted; each payment is half the previous bill, due 31 January and 31 July.
const PAYMENTS_ON_ACCOUNT = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/understand-self-assessment-bill/payments-on-account"
  : "";
const GIFT_AID = RULE_SOURCE_LINKS_BUILT ? "https://www.gov.uk/donating-to-charity/gift-aid" : "";
// Current guidance, no tax year named: PSA 1,000 / 500 / 0.
const PSA = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/apply-tax-free-interest-on-savings/how-much-is-tax-free"
  : "";
// HMRC per-year table, checked 2026-11-13: 40,000 for 2020/21 to 2022/23, 60,000 from 2023/24.
const ANNUAL_ALLOWANCE = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/rates-and-allowances-pension-schemes/pension-schemes-rates"
  : "";
// Page text read for E25-T1: "In the 2026 to 2027 tax year, the maximum you can save in ISAs is £20,000".
const ISA = RULE_SOURCE_LINKS_BUILT ? "https://www.gov.uk/individual-savings-accounts" : "";

// High Income Child Benefit Charge. The page states both regimes: over 50,000 and 1% per 100 for tax years
// up to and including 2023 to 2024; over 60,000 and 1% per 200 from 2024 to 2025 (read for E25-T2, 2026-11-13).
const HICBC_PAGE = RULE_SOURCE_LINKS_BUILT ? "https://www.gov.uk/child-benefit-tax-charge" : "";
// Weekly rates table (E25-T2, 2026-11-13): 2025 to 2026 26.05 / 17.25; 2026 to 2027 27.05 / 17.90.
const CHILD_BENEFIT_RATES = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/rates-and-allowances-tax-credits-child-benefit-and-guardians-allowance/tax-credits-child-benefit-and-guardians-allowance"
  : "";
/** A supported year whose rates are law (every supported year except the provisional ones). */
type UkLawYear = Exclude<UkTaxYear, UkProvisionalTaxYear>;

// The instrument that sets each year's weekly rates by amending reg 2(1)(a) (enhanced rate, eldest
// or only child) and (b) (other cases) of SI 2006/965. Each was read by fable-decider on 2026-11-25,
// as made and as the point-in-time reg 2: every figure in UK_CHILD_BENEFIT matches. Each comes into
// force on the first Monday on or after 6 April, the first week whose Monday is in the tax year.
const CHILD_BENEFIT_INSTRUMENTS: Record<UkLawYear, string> = {
  // SI 2020/298 reg 5: 20.70 -> 21.05, 13.70 -> 13.95, in force 6 April 2020.
  "2020/21": "https://www.legislation.gov.uk/uksi/2020/298/made",
  // SI 2021/156 reg 5: 21.05 -> 21.15, 13.95 -> 14.00, in force 12 April 2021.
  "2021/22": "https://www.legislation.gov.uk/uksi/2021/156/made",
  // SI 2022/231 reg 5: 21.15 -> 21.80, 14.00 -> 14.45, in force 11 April 2022.
  "2022/23": "https://www.legislation.gov.uk/uksi/2022/231/made",
  // SI 2023/237 reg 5: 21.80 -> 24.00, 14.45 -> 15.90, in force 10 April 2023.
  "2023/24": "https://www.legislation.gov.uk/uksi/2023/237/made",
  // SI 2024/247 reg 5: 24.00 -> 25.60, 15.90 -> 16.95, in force 8 April 2024.
  "2024/25": "https://www.legislation.gov.uk/uksi/2024/247/made",
  // SI 2025/292 art 2: 25.60 -> 26.05, 16.95 -> 17.25, in force 7 April 2025.
  "2025/26": "https://www.legislation.gov.uk/uksi/2025/292/made",
  // SI 2026/232 art 2: 26.05 -> 27.05, 17.25 -> 17.90, in force 6 April 2026.
  "2026/27": "https://www.legislation.gov.uk/uksi/2026/232/made",
};

function childBenefitSource(year: UkLawYear): UkRuleSource {
  const instrument = RULE_SOURCE_LINKS_BUILT ? CHILD_BENEFIT_INSTRUMENTS[year] : "";
  return verified(instrument, [CHILD_BENEFIT_RATES]);
}

// Scottish rates and limits are set each year by the Scottish rate resolution (ITA 2007 s.11A).
// fable-decider read each motion as agreed on 2026-11-25 at
// https://www.parliament.scot/chamber-and-committees/votes-and-motions/<ref>, and every rate and
// limit in UK_SCOTLAND_INCOME_TAX matches: 2020/21 S5M-21090 (4 March 2020), 2021/22 S5M-24225
// (25 February 2021), 2022/23 S6M-03019 (2 February 2022), 2023/24 S6M-07853 (9 February 2023),
// 2024/25 S6M-12252 (22 February 2024), 2025/26 S6M-16531 (20 February 2025), 2026/27 S6M-20844
// (19 February 2026). From 2024/25 the resolution says its limits are income above the personal
// allowance, the frame the engine uses, 125,140 included. Named, not linked: every registry URL is
// on gov.uk or legislation.gov.uk.

const PRE_2023: ReadonlySet<UkTaxYear> = new Set<UkTaxYear>(["2020/21", "2021/22", "2022/23"]);

function employerPage(year: UkTaxYear): string {
  if (!RULE_SOURCE_LINKS_BUILT) {
    return "";
  }
  const [a, b] = year.split("/");
  return `https://www.gov.uk/guidance/rates-and-thresholds-for-employers-${a}-to-${(a?.slice(0, 2) ?? "20") + b}`;
}

const verified = (url: string, additionalUrls?: ReadonlyArray<string>): UkRuleSource =>
  additionalUrls ? { url, additionalUrls, status: "verified" } : { url, status: "verified" };

const unverified = (
  url: string,
  note: string,
  additionalUrls?: ReadonlyArray<string>,
): UkRuleSource => ({
  url,
  ...(additionalUrls ? { additionalUrls } : {}),
  status: "unverified",
  note: `UNVERIFIED: ${note}`,
});

const NOTE_NI_EARLY =
  "Class 1 lower earnings limit 6,240 and all Class 4 figures (no GOV.UK page reached)";
const NOTE_NI_2022_23 =
  "Class 1 NI is a full-year approximation of mid-year changes. Primary threshold 11,908 and rates 12.73% / 2.73% are the annual-method figures GOV.UK prints for directors, applied to all employees; per-period figures are PT 9,880 then 12,570 and 13.25% then 12%. Employer 14.53% is likewise the directors' annual blend (15.05% then 13.8%). Class 4 unconfirmed";
const NOTE_NI_2023_24 =
  "Class 1 main rate 11.5% is printed on the GOV.UK 2023 to 2024 employer page as the directors' whole-year rate; applying it to ordinary employees (12% to 5 Jan 2024, then 10%) is an approximation";

const NEW_SP_WHAT_YOULL_GET = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/new-state-pension/what-youll-get"
  : "";
const NEW_SP_ELIGIBILITY = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/new-state-pension/eligibility"
  : "";
const STATE_PENSION_AGE_PAGE = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/state-pension-age"
  : "";
const BENEFIT_RATES_2023_24 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/benefit-and-pension-rates-2023-to-2024"
  : "";
const BENEFIT_RATES_2024_25 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/benefit-and-pension-rates-2024-to-2025/benefit-and-pension-rates-2024-to-2025"
  : "";
const BENEFIT_RATES_2025_26 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/benefit-and-pension-rates-2025-to-2026/benefit-and-pension-rates-2025-to-2026"
  : "";
const BENEFIT_RATES_2026_27 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/benefit-and-pension-rates-2026-to-2027/proposed-benefit-and-pension-rates-2026-to-2027"
  : "";
const BENEFIT_RATES_2027_28 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/benefit-and-pension-rates-2027-to-2028/proposed-benefit-and-pension-rates-2027-to-2028"
  : "";

/** Years with a full new State Pension rate. 2027/28 is announced but not yet a supported tax year. */
export const UK_STATE_PENSION_YEARS = [
  "2020/21",
  "2021/22",
  "2022/23",
  "2023/24",
  "2024/25",
  "2025/26",
  "2026/27",
  "2027/28",
] as const;
export type UkStatePensionYear = (typeof UK_STATE_PENSION_YEARS)[number];

const NOTE_SP_EARLY =
  "full new State Pension and basic State Pension weekly rates for 2020/21 to 2022/23 are not on a GOV.UK page reached for this check (the cited pages start at 2023/24)";

function statePensionSource(year: UkStatePensionYear): UkRuleSource {
  switch (year) {
    case "2020/21":
    case "2021/22":
    case "2022/23":
      return unverified(NEW_SP_WHAT_YOULL_GET, NOTE_SP_EARLY, [BENEFIT_RATES_2023_24]);
    case "2023/24":
    case "2024/25":
      // The 2024 to 2025 page prints the 2023/24 and 2024/25 columns.
      return verified(BENEFIT_RATES_2024_25);
    case "2025/26":
      return verified(BENEFIT_RATES_2025_26);
    case "2026/27":
      return verified(NEW_SP_WHAT_YOULL_GET, [BENEFIT_RATES_2026_27]);
    case "2027/28":
      // Read 2026-11-13 on the 2027 to 2028 rates page (published 2026-11-11): full rate 250.70, basic 192.10.
      return verified(BENEFIT_RATES_2027_28);
  }
}

/** Registry entry for every State Pension year, including 2027/28 which is not a supported tax year. */
export const UK_STATE_PENSION_SOURCES: Record<UkStatePensionYear, UkRuleSource> =
  Object.fromEntries(UK_STATE_PENSION_YEARS.map((y) => [y, statePensionSource(y)])) as Record<
    UkStatePensionYear,
    UkRuleSource
  >;

/**
 * State Pension age (67, phasing up from 66 for people born 6 Apr 1960 to 5 Mar 1961) and the
 * qualifying-years rules. Qualifying years (35 full, 10 minimum) are confirmed on the eligibility and
 * what-you'll-get pages. The age figure itself is only reachable through GOV.UK's calculator, so it is
 * unverified.
 */
export const UK_STATE_PENSION_RULE_SOURCES = {
  qualifyingYears: /* @__PURE__ */ verified(NEW_SP_WHAT_YOULL_GET, [NEW_SP_ELIGIBILITY]),
  // Pure, so a bundle that never reads these sources drops the note with them.
  statePensionAge: /* @__PURE__ */ unverified(
    STATE_PENSION_AGE_PAGE,
    "State Pension age 67 (66 phasing up for people born 6 April 1960 to 5 March 1961) is not stated in text on the GOV.UK page, which is a calculator",
  ),
} as const;

/**
 * Primary sources for UK residential property transaction taxes (E39 S1b, MA7):
 * - England & Northern Ireland SDLT: GOV.UK residential property rates (from 1 April 2025)
 * - Scotland LBTT: Revenue Scotland residential property rates and first-time buyer relief
 * - Wales LTT: Welsh Revenue Authority / GOV.WALES main residential rates (from 10 October 2022)
 */
export const UK_PROPERTY_TRANSACTION_TAX_SOURCES = {
  sdlt: verified(
    RULE_SOURCE_LINKS_BUILT
      ? "https://www.gov.uk/stamp-duty-land-tax/residential-property-rates"
      : "",
  ),
  lbtt: verified(
    RULE_SOURCE_LINKS_BUILT
      ? "https://www.revenue.scot/taxes/land-buildings-transaction-tax/residential-property"
      : "",
  ),
  ltt: verified(
    RULE_SOURCE_LINKS_BUILT ? "https://www.gov.wales/land-transaction-tax-rates-and-bands" : "",
  ),
} as const satisfies Record<"sdlt" | "lbtt" | "ltt", UkRuleSource>;

/**
 * Making Tax Digital for Income Tax thresholds and start dates (mtd-income-tax.ts): regulations
 * 22 to 27 of SI 2026/336 as made, with GOV.UK's guidance on who must use it and qualifying income.
 * Confirmed by fable-decider on 2026-11-25.
 */
export const MTD_INCOME_TAX_SOURCES = {
  thresholds: verified(
    RULE_SOURCE_LINKS_BUILT
      ? "https://www.legislation.gov.uk/uksi/2026/336/regulation/27/made"
      : "",
    [
      RULE_SOURCE_LINKS_BUILT
        ? "https://www.legislation.gov.uk/uksi/2026/336/regulation/23/made"
        : "",
      RULE_SOURCE_LINKS_BUILT
        ? "https://www.legislation.gov.uk/uksi/2026/336/regulation/26/made"
        : "",
      RULE_SOURCE_LINKS_BUILT
        ? "https://www.gov.uk/guidance/check-if-youre-eligible-for-making-tax-digital-for-income-tax"
        : "",
      RULE_SOURCE_LINKS_BUILT
        ? "https://www.gov.uk/guidance/work-out-your-qualifying-income-for-making-tax-digital-for-income-tax"
        : "",
    ],
  ),
} as const satisfies Record<"thresholds", UkRuleSource>;

function buildYear(year: UkLawYear): UkRuleSources {
  const employer = employerPage(year);
  const is2026 = year === "2026/27";
  const pre2023 = PRE_2023.has(year);

  const niClass1 =
    year === "2022/23"
      ? unverified(employer, NOTE_NI_2022_23, [NIC_RATES])
      : year === "2023/24"
        ? unverified(employer, NOTE_NI_2023_24, [NIC_RATES])
        : verified(employer, [NIC_RATES]);

  const niClass4 =
    year === "2020/21" || year === "2021/22"
      ? unverified(employer, NOTE_NI_EARLY, [NIC_RATES])
      : year === "2022/23"
        ? unverified(employer, NOTE_NI_2022_23, [NIC_RATES])
        : verified(employer, [NIC_RATES]);

  const studentLoan =
    year === "2020/21"
      ? unverified(
          employer,
          "Plan 4 student loan threshold is not on the 2020 to 2021 employer page",
        )
      : year === "2023/24" || year === "2024/25" || year === "2025/26"
        ? unverified(
            employer,
            "Plan 5 threshold 25,000 is not listed on this year's GOV.UK employer page",
          )
        : verified(employer);

  return {
    personalAllowance: verified(pre2023 ? INCOME_TAX_RATES : INCOME_TAX_PAST, [INCOME_TAX_RATES]),
    personalAllowanceTaper: pre2023
      ? unverified(
          INCOME_TAX_RATES,
          "personal allowance taper rate (GBP1 per GBP2) is not stated on the archived GOV.UK pages",
          [ADJUSTED_NET_INCOME],
        )
      : verified(INCOME_TAX_PAST, [ADJUSTED_NET_INCOME]),
    incomeTaxEwni: verified(INCOME_TAX_PAST, [INCOME_TAX_RATES]),
    // Every rate and limit also read in that year's Scottish rate resolution (see above).
    incomeTaxScotland: verified(INCOME_TAX_RATES, [INCOME_TAX_PAST]),
    niClass1,
    niClass4,
    employerNi:
      year === "2022/23"
        ? unverified(employer, NOTE_NI_2022_23, [NIC_RATES])
        : verified(employer, [NIC_RATES]),
    studentLoan,
    savingsAllowance: is2026
      ? verified(PSA)
      : unverified(
          PSA,
          "personal savings allowance 1,000 / 500 / 0 is only confirmed as current guidance, not for this year",
        ),
    // Pre-2023 dividends are verified from ITA 2007 s.8 and s.13A point-in-time versions
    // (see the DIVIDENDS table comment in uk-tax-year.ts).
    dividends: verified(TAX_ON_DIVIDENDS, [INCOME_TAX_PAST]),
    giftAid: verified(GIFT_AID, [ADJUSTED_NET_INCOME]),
    pensionAnnualAllowance: verified(ANNUAL_ALLOWANCE),
    isaAllowance: is2026
      ? verified(ISA)
      : unverified(
          ISA,
          "ISA allowance 20,000 is only confirmed for 2026/27 on GOV.UK, not for this year",
        ),
    statePension: UK_STATE_PENSION_SOURCES[year],
    hicbc: verified(HICBC_PAGE),
    childBenefit: childBenefitSource(year),
    tradingAllowance: is2026
      ? verified(TRADING_PROPERTY_ALLOWANCES)
      : unverified(
          TRADING_PROPERTY_ALLOWANCES,
          "trading allowance 1,000 is only confirmed as current guidance, not for this year",
        ),
    propertyAllowance: is2026
      ? verified(TRADING_PROPERTY_ALLOWANCES)
      : unverified(
          TRADING_PROPERTY_ALLOWANCES,
          "property allowance 1,000 is only confirmed as current guidance, not for this year",
        ),
    paymentsOnAccount: is2026
      ? verified(PAYMENTS_ON_ACCOUNT)
      : unverified(
          PAYMENTS_ON_ACCOUNT,
          "payments on account thresholds (1,000 and 80%) are only confirmed as current guidance, not for this year",
        ),
  };
}

/** Unique source URLs for a year: primary pages first, then additional ones, in key order. */
export function ruleSourceUrls(year: UkTaxYear): Array<string> {
  const entries = ruleEntriesFor(year);
  return [
    ...new Set([...entries.map((e) => e.url), ...entries.flatMap((e) => e.additionalUrls ?? [])]),
  ];
}

// ---------------------------------------------------------------------------
// Provisional years (2027/28): tables held, not yet supported
// ---------------------------------------------------------------------------

/** A provisional year's registry: every supported key plus the separate property and savings rates. */
export type UkProvisionalRuleSources = UkRuleSources & {
  propertyRates: UkRuleSource;
  savingsRates: UkRuleSource;
};

const announced = (
  url: string,
  note: string,
  additionalUrls?: ReadonlyArray<string>,
): UkRuleSource => ({
  url,
  ...(additionalUrls ? { additionalUrls } : {}),
  status: "announced",
  note: `ANNOUNCED, NOT YET LAW: ${note}`,
});

// All read 2026-11-19.
// Finance Act 2026 (c. 11), Royal Assent 18 March 2026.
const FA_2026 = (section: number) =>
  RULE_SOURCE_LINKS_BUILT
    ? `https://www.legislation.gov.uk/ukpga/2026/11/section/${section}/enacted`
    : "";
const FA_2026_SCH_1 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.legislation.gov.uk/ukpga/2026/11/schedule/1/enacted"
  : "";
// Budget 2026 (28 October 2026) overview of tax legislation and rates, updated 5 November 2026.
const OOTLAR_2026 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/budget-2026-overview-of-tax-legislation-and-rates-ootlar/budget-2026-overview-of-tax-legislation-and-rates-ootlar"
  : "";
const OOTLAR_2026_ANNEX_A = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/publications/budget-2026-overview-of-tax-legislation-and-rates-ootlar/annex-a-rates-and-allowances"
  : "";
// Finance Bill 2026-27 (bills.parliament.uk/bills/4316) was at Commons second reading on 19 November
// 2026. Named in the notes, not linked: every registry URL is on gov.uk or legislation.gov.uk.
// DfE and Welsh Government, 12 November 2026: Plan 2, Plan 3 and Plan 5 thresholds for 2027/28.
const STUDENT_LOAN_THRESHOLDS_2027_28 = RULE_SOURCE_LINKS_BUILT
  ? "https://www.gov.uk/government/news/student-loans-repayment-threshold-announcement"
  : "";

const NOTE_CURRENT_GUIDANCE = (what: string, verb: "is" | "are" = "is") =>
  `${what} ${verb} only confirmed as current guidance, not for this year`;

function buildProvisionalYear(year: UkProvisionalTaxYear): UkProvisionalRuleSources {
  return {
    personalAllowance: verified(FA_2026(10), [OOTLAR_2026_ANNEX_A]),
    personalAllowanceTaper: verified(OOTLAR_2026_ANNEX_A, [ADJUSTED_NET_INCOME]),
    incomeTaxEwni: announced(
      OOTLAR_2026,
      "main rates 20/40/45 for 2027/28 are set by Finance Bill 2026-27 (OOTLAR 1.3); the allowance and basic rate limit are enacted (Finance Act 2026 s.10)",
      [OOTLAR_2026_ANNEX_A, FA_2026(10)],
    ),
    incomeTaxScotland: unverified(
      INCOME_TAX_RATES,
      "Scottish rates and bands for 2027/28 are not published (set by the Scottish rate resolution), so a Scottish estimate for 2027/28 is refused",
    ),
    niClass1: announced(
      OOTLAR_2026_ANNEX_A,
      "Class 1 thresholds for 2027/28 (LEL 133, PT 242, UEL 967 a week) are from the Budget 2026 rates annex; the 2027/28 contribution regulations were not found",
      [NIC_RATES],
    ),
    niClass4: announced(
      OOTLAR_2026_ANNEX_A,
      "Class 4 limits for 2027/28 (12,570 and 50,270) are from the Budget 2026 rates annex",
      [NIC_RATES],
    ),
    employerNi: announced(
      OOTLAR_2026_ANNEX_A,
      "employer rate 15% and secondary threshold (96 a week) for 2027/28 are from the Budget 2026 rates annex",
      [NIC_RATES],
    ),
    studentLoan: announced(
      STUDENT_LOAN_THRESHOLDS_2027_28,
      "Plan 2, Plan 5 and postgraduate thresholds for 2027/28 are from the DfE announcement of 12 November 2026; Plan 1 and Plan 4 thresholds are not published, so they are refused",
    ),
    savingsAllowance: verified(OOTLAR_2026_ANNEX_A, [FA_2026(9), PSA]),
    dividends: verified(FA_2026(4), [OOTLAR_2026_ANNEX_A, TAX_ON_DIVIDENDS]),
    giftAid: verified(GIFT_AID, [ADJUSTED_NET_INCOME]),
    pensionAnnualAllowance: verified(OOTLAR_2026_ANNEX_A, [ANNUAL_ALLOWANCE]),
    isaAllowance: verified(OOTLAR_2026_ANNEX_A, [ISA]),
    statePension: UK_STATE_PENSION_SOURCES[year],
    hicbc: verified(HICBC_PAGE),
    childBenefit: announced(
      OOTLAR_2026_ANNEX_A,
      "Child Benefit weekly rates for 2027/28 (28.00 and 18.55) are from the Budget 2026 rates annex; the uprating order was not checked",
      [CHILD_BENEFIT_RATES],
    ),
    tradingAllowance: unverified(
      TRADING_PROPERTY_ALLOWANCES,
      NOTE_CURRENT_GUIDANCE("trading allowance 1,000"),
    ),
    propertyAllowance: unverified(
      TRADING_PROPERTY_ALLOWANCES,
      NOTE_CURRENT_GUIDANCE("property allowance 1,000"),
    ),
    paymentsOnAccount: unverified(
      PAYMENTS_ON_ACCOUNT,
      NOTE_CURRENT_GUIDANCE("payments on account thresholds (1,000 and 80%)", "are"),
    ),
    propertyRates: announced(
      OOTLAR_2026,
      "property rates 24/44/49 for 2027/28 are in Finance Bill 2026-27 (OOTLAR 1.2); Finance Act 2026 s.7 enacts 22/42/47 until then. Property income sits above other non-savings income and below savings and dividends (s.6), and the finance-cost credit uses the property basic rate (Sch 1 para 40)",
      [OOTLAR_2026_ANNEX_A, FA_2026(7), FA_2026(6), FA_2026_SCH_1],
    ),
    savingsRates: announced(
      OOTLAR_2026,
      "savings rates 24/44/49 for 2027/28 are in Finance Bill 2026-27 (OOTLAR 1.1); Finance Act 2026 s.5 enacts 22/42/47 until then",
      [OOTLAR_2026_ANNEX_A, FA_2026(5)],
    ),
  };
}

/** Registry for the provisional years, kept apart from UK_RULE_SOURCES (supported years only). */
export const UK_PROVISIONAL_RULE_SOURCES: Record<UkProvisionalTaxYear, UkProvisionalRuleSources> =
  Object.fromEntries(PROVISIONAL_UK_TAX_YEARS.map((y) => [y, buildProvisionalYear(y)])) as Record<
    UkProvisionalTaxYear,
    UkProvisionalRuleSources
  >;

const PROVISIONAL_KEYS = [...UK_RULE_KEYS, "propertyRates", "savingsRates"] as const;

function isProvisional(year: string): year is UkProvisionalTaxYear {
  return (PROVISIONAL_UK_TAX_YEARS as ReadonlyArray<string>).includes(year);
}

/**
 * Every supported year's registry. A provisional year (2027/28) uses its provisional registry,
 * which also has the property and savings rate keys.
 */
export const UK_RULE_SOURCES: Record<UkTaxYear, UkRuleSources> = Object.fromEntries(
  SUPPORTED_UK_TAX_YEARS.map((y) => [
    y,
    isProvisional(y) ? UK_PROVISIONAL_RULE_SOURCES[y] : buildYear(y),
  ]),
) as Record<UkTaxYear, UkRuleSources>;

/** The registry for a year. */
export function ruleSourcesFor(year: UkTaxYear): UkRuleSources {
  return UK_RULE_SOURCES[year];
}

/** A year's sources in key order. A provisional year adds the property and savings rate keys. */
function ruleEntriesFor(year: UkTaxYear): Array<UkRuleSource> {
  if (isProvisional(year)) {
    const provisional = UK_PROVISIONAL_RULE_SOURCES[year];
    return PROVISIONAL_KEYS.map((key) => provisional[key]);
  }
  const sources = ruleSourcesFor(year);
  return UK_RULE_KEYS.map((key) => sources[key]);
}

/** Unique "ANNOUNCED, NOT YET LAW: <reason>" lines for a provisional year, in key order. */
export function ruleAnnouncedNotes(year: UkProvisionalTaxYear): Array<string> {
  const notes: Array<string> = [];
  for (const key of PROVISIONAL_KEYS) {
    const e = UK_PROVISIONAL_RULE_SOURCES[year][key];
    if (e.status === "announced" && e.note && !notes.includes(e.note)) {
      notes.push(e.note);
    }
  }
  return notes;
}

/** Unique "UNVERIFIED: <reason>" lines for a year, in key order. */
export function ruleUnverifiedNotes(year: UkTaxYear): Array<string> {
  const notes: Array<string> = [];
  for (const e of ruleEntriesFor(year)) {
    if (e.status === "unverified" && e.note && !notes.includes(e.note)) {
      notes.push(e.note);
    }
  }
  return notes;
}
