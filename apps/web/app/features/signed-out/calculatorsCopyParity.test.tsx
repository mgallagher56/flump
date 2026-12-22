// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PayoffResult } from "@flump/finance-engine";
import { ASSUMPTION_COPY, DELTA_PANEL_COPY, pensionPreviewSentence } from "@repo/ui";
import {
  DEBT_SNOWBALL_COPY,
  debtSnowballAnnouncement,
  MORTGAGE_ISA_COPY,
  mortgageIsaAnnouncement,
  OVERDRAFT_COPY,
  overdraftAnnouncement,
  SECTION24_COPY,
  section24Announcement,
  section24CarriedForward,
  STUDENT_LOAN_COPY,
  studentLoanAnnouncement,
  ZERO_PERCENT_COPY,
  ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT,
  zeroPercentAnnouncement,
} from "@repo/ui/calculators";
import { TOOLS_INDEX_DESCRIPTION, TOOLS_INDEX_TITLE } from "@repo/ui/tools";
import { describe, expect, it } from "vite-plus/test";

/**
 * The mobile Calculators screens say what web's tools say (E12 S14, plan 9.10g). The app keeps its
 * words in `apps/mobile/src/copy/calculators.ts`; this test, run by web's suite so a web-only
 * change fails at once, pins each one to web's own `*_COPY` constant and announcement. The mobile
 * file sits outside this project, so it is loaded by path. The
 * mobile-only words are the website link to each tool's guide (ruling 3); the index line leaves out
 * "No account needed", since the app is signed in (ruling 1).
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);
/** The tax trap tool's words are in its own `copy.ts`, which no package entry exports. */
const TAX_TRAP_DIR = new URL(
  "../../../../../packages/ui/src/calculators/TaxTrapCalculator/",
  import.meta.url,
);

type Words = Record<string, string>;
interface Payoff {
  debtFreeDate: string;
  totalInterest: number;
}
interface MobileCalculators {
  CALCULATORS: Words;
  DEBT_METHODS: Words;
  ZERO_PERCENT: Words;
  OVERDRAFT: Words;
  MORTGAGE_ISA: Words;
  ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT: string;
  debtLegend(n: number, kind?: string): string;
  editDebtLabel(n: number): string;
  removeDebtLabel(n: number): string;
  dateAvalancheSooner(date: string): string;
  dateSnowballSooner(date: string): string;
  debtMethodsAnnouncement(
    branch: "nothingOwed" | "notPaidOff" | "both",
    avalanche: Payoff,
    snowball: Payoff,
  ): string;
  zeroPercentAnnouncement(monthly: number): string;
  overdraftMonthLine(monthly: number): string;
  overdraftAnnouncement(annual: number): string;
  mortgageIsaSooner(sooner: string): string;
  mortgageIsaAnnouncement(interestSaved: number, isaGrowth: number): string;
  UNVERIFIED_LEAD: string;
  STUDENT_LOAN: Words;
  STUDENT_LOAN_PLANS: ReadonlyArray<{ value: string; label: string }>;
  studentLoanWrittenOff(years: number): string;
  studentLoanRate(ratePercent: number, threshold: number): string;
  studentLoanAnnouncement(monthly: number, annual: number): string;
  SECTION24: Words;
  section24CarriedForward(amount: number): string;
  section24Announcement(tax: number, cash: number): string;
  TAX_TRAP: Words;
  TAX_TRAP_REGIONS: Words;
  TAX_TRAP_CHILDCARE_LINK: string;
  TAX_TRAP_CHILDCARE_URL: string;
  taxTrapChildcareNote(limit: number): string;
  taxTrapFactLine(taperStart: number): string;
  taxTrapTaperNote(taperStart: number, taperEnd: number): string;
  taxTrapChildcareStatus(ani: number, over: boolean, limit: number): string;
  taxTrapAnnouncement(contribution: number, takeHomeChange: number, reaches: number): string;
  TAX_ASSUMPTIONS: Words;
  NOT_CONFIRMED: string;
  PAY_RISE: Words;
  PAY_RISE_HOUSEHOLD: Words;
  PAY_RISE_PENSION_METHODS: Words;
  PAY_RISE_PLAN_LABELS: Words;
  DEDUCTIONS: Words;
  DEDUCTION_ROWS: ReadonlyArray<{ key: string; label: string }>;
  PAY_RISE_FROM_PAY: string;
  payRisePensionSentence(
    contribution: number,
    takeHomeChange: number,
    reaches: number,
    digits: 0 | 2,
  ): string;
  payRiseAnnouncement(takeHome: number, digits: 0 | 2): string;
}

/** The pay rise tool's words (`TakeHomeDeltaPanel/copy.ts`), which no package entry exports whole. */
interface WebPayRise {
  EXPLORER_COPY: WebWords & { regionOptions: Words; pensionMethodOptions: Words };
  HOUSEHOLD_CHILD_BENEFIT_COPY: Words;
  DELTA_PANEL_COPY: WebWords;
  DELTA_TABLE_ROWS: ReadonlyArray<{ key: string; label: string }>;
  STUDENT_LOAN_PLAN_LABELS: Words;
  pensionPreviewSentence(contribution: string, takeHomeChange: string, reaches: string): string;
  liveTakeHomeMessage(takeHome: string): string;
}

const PAY_RISE_COPY = new URL(
  "../../../../../packages/ui/src/patterns/TakeHomeDeltaPanel/copy.ts",
  import.meta.url,
);

const loadPayRise = async (): Promise<WebPayRise> => {
  const words: WebPayRise = await import(/* @vite-ignore */ fileURLToPath(PAY_RISE_COPY));
  return words;
};

interface WebTaxTrap {
  TAX_TRAP_COPY: WebWords & {
    regionOptions: Words;
    childcareNote: string;
    childcareSource: string;
  };
  factLine(threshold: string): string;
  taperNote(threshold: string): string;
  taperRange(start: string, end: string): string;
  childcareStatus(ani: string, over: boolean): string;
}

const loadTaxTrap = async (): Promise<WebTaxTrap> => {
  const words: WebTaxTrap = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy.ts", TAX_TRAP_DIR))
  );
  return words;
};

const load = async (): Promise<MobileCalculators> => {
  const words: MobileCalculators = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/calculators.ts", MOBILE_SRC))
  );
  return words;
};

/** A web `*_COPY` constant: words, functions that put figures into words, and option lists. */
type WebWords = Readonly<
  Record<
    string,
    | string
    | ((...args: never) => string)
    | ReadonlyArray<{ readonly value: string; readonly label: string }>
    | Readonly<Record<string, string>>
  >
>;

/** Every mobile word is web's word under the same key. */
const expectSubset = (mobile: Words, web: WebWords) => {
  for (const [key, value] of Object.entries(mobile)) {
    expect([key, value]).toEqual([key, web[key]]);
  }
};

/** A payoff with the fields the announcement reads; the schedule is not read. */
const payoff = (
  debtFreeDate: string,
  totalInterest: number,
  months: number,
  payoffAchievable = true,
): PayoffResult => ({
  debtFreeDate,
  totalInterest,
  months,
  payoffAchievable,
  totalPaid: 0,
  monthlySchedule: [],
});

describe("the mobile Calculators say what web's tools say", () => {
  it("the list's title, and its line without 'No account needed' and with it when signed out", async () => {
    const { CALCULATORS } = await load();
    // Web renamed the list "Calculators" and moved "free during the beta" into its line (feature
    // review names, December 2026); the app follows in its own change. Once it has, these fail:
    // compare CALCULATORS.title, description and signedOutDescription with web's again.
    expect([TOOLS_INDEX_TITLE, TOOLS_INDEX_DESCRIPTION]).toEqual([
      "Calculators",
      "Free during the beta, for UK debt, mortgages, student loans and tax. No account needed.",
    ]);
    expect(CALCULATORS.title).toBe("UK money calculators, free during the beta");
    expect(`${CALCULATORS.description} No account needed.`).toBe(
      "Calculators for UK debt, mortgages, student loans and tax. No account needed.",
    );
    expect(CALCULATORS.signedOutDescription).toBe(
      "Calculators for UK debt, mortgages, student loans and tax. No account needed.",
    );
    // Mobile-only: the guide and common questions stay on the website (ruling 3).
    expect(CALCULATORS.guideOnWebsite).toBe("Guide and common questions on the website");
  });

  it("debt payoff methods: every word, the row names and the announcement's branches", async () => {
    const m = await load();
    expectSubset(m.DEBT_METHODS, DEBT_SNOWBALL_COPY);
    expect(Object.keys(m.DEBT_METHODS)).toHaveLength(27);
    for (const [n, kind] of [
      [1, "credit card"],
      [3, undefined],
    ] as const) {
      expect(m.debtLegend(n, kind)).toBe(DEBT_SNOWBALL_COPY.debtLegend(n, kind));
      expect(m.editDebtLabel(n)).toBe(DEBT_SNOWBALL_COPY.editLabel(n));
      expect(m.removeDebtLabel(n)).toBe(DEBT_SNOWBALL_COPY.removeLabel(n));
    }
    expect(m.dateAvalancheSooner("October 2029")).toBe(
      DEBT_SNOWBALL_COPY.dateAvalancheSooner("October 2029"),
    );
    expect(m.dateSnowballSooner("October 2029")).toBe(
      DEBT_SNOWBALL_COPY.dateSnowballSooner("October 2029"),
    );
    const avalanche = payoff("August 2029", 1864, 32);
    const snowball = payoff("September 2029", 2131, 33);
    expect(m.debtMethodsAnnouncement("both", avalanche, snowball)).toBe(
      debtSnowballAnnouncement({ avalanche, snowball }),
    );
    expect(m.debtMethodsAnnouncement("both", avalanche, snowball)).toBe(
      "Illustration: highest rate first, estimated debt-free date August 2029, total interest £1,864. Smallest balance first, estimated debt-free date September 2029, total interest £2,131",
    );
    expect(m.debtMethodsAnnouncement("nothingOwed", avalanche, snowball)).toBe(
      debtSnowballAnnouncement({ avalanche, snowball }, true),
    );
    const stuck = payoff("September 2029", 2131, 33, false);
    expect(m.debtMethodsAnnouncement("notPaidOff", avalanche, stuck)).toBe(
      debtSnowballAnnouncement({ avalanche, snowball: stuck }),
    );
  });

  it("0% balance transfer: every word and both announcements", async () => {
    const m = await load();
    expectSubset(m.ZERO_PERCENT, ZERO_PERCENT_COPY);
    expect(Object.keys(m.ZERO_PERCENT)).toHaveLength(18);
    expect(m.zeroPercentAnnouncement(200)).toBe(zeroPercentAnnouncement("£200"));
    expect(m.ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT).toBe(ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT);
  });

  it("overdraft: every word, the monthly line and the announcement", async () => {
    const m = await load();
    expectSubset(m.OVERDRAFT, OVERDRAFT_COPY);
    expect(Object.keys(m.OVERDRAFT)).toHaveLength(7);
    expect(m.overdraftMonthLine(39.9)).toBe(`£40 ${OVERDRAFT_COPY.monthLine}`);
    expect(m.overdraftAnnouncement(478.8)).toBe(overdraftAnnouncement("£479"));
  });

  it("mortgage or ISA: every word, the sooner sentence and the announcement", async () => {
    const m = await load();
    expectSubset(m.MORTGAGE_ISA, MORTGAGE_ISA_COPY);
    expect(Object.keys(m.MORTGAGE_ISA)).toHaveLength(16);
    expect(m.mortgageIsaSooner("5 years 4 months")).toBe(
      MORTGAGE_ISA_COPY.explainerSooner("5 years 4 months"),
    );
    expect(m.mortgageIsaAnnouncement(36_349, 99_388)).toBe(
      mortgageIsaAnnouncement("£36,349", "£99,388"),
    );
  });

  it("student loan: every word, the plans, the written off line, the rate line and the announcement", async () => {
    const m = await load();
    expectSubset(m.STUDENT_LOAN, STUDENT_LOAN_COPY);
    expect(Object.keys(m.STUDENT_LOAN)).toHaveLength(13);
    expect(m.STUDENT_LOAN_PLANS).toEqual(STUDENT_LOAN_COPY.plans);
    expect(m.studentLoanWrittenOff(30)).toBe(STUDENT_LOAN_COPY.outcomeWrittenOff(30));
    expect(m.studentLoanRate(9, 29_385)).toBe(STUDENT_LOAN_COPY.explainerRate("9", "£29,385"));
    expect(m.studentLoanAnnouncement(64.61, 775.35)).toBe(studentLoanAnnouncement("£65", "£775"));
  });

  it("Section 24: every word, the carried forward line, the announcement and the notice lead", async () => {
    const m = await load();
    expectSubset(m.SECTION24, SECTION24_COPY);
    expect(Object.keys(m.SECTION24)).toHaveLength(19);
    expect(m.section24CarriedForward(4000)).toBe(section24CarriedForward("£4,000"));
    // A cash loss keeps its minus sign, as web's formatMoney.
    expect(m.section24Announcement(2200, -6200)).toBe(section24Announcement("£2,200", "-£6,200"));
    expect(m.UNVERIFIED_LEAD).toBe(DELTA_PANEL_COPY.unverifiedBanner);
  });

  it("income above £100,000: every word, each sentence, the childcare link and the assumptions", async () => {
    const m = await load();
    const web = await loadTaxTrap();
    expectSubset(m.TAX_TRAP, web.TAX_TRAP_COPY);
    expect(Object.keys(m.TAX_TRAP)).toHaveLength(22);
    expect(m.TAX_TRAP_REGIONS).toEqual(web.TAX_TRAP_COPY.regionOptions);
    // The childcare note, with the engine's £100,000 put in where web types it.
    expect(m.taxTrapChildcareNote(100_000)).toBe(web.TAX_TRAP_COPY.childcareNote);
    // Mobile only: "(opens in a new tab)" goes, since a phone opens the browser.
    expect(`${m.TAX_TRAP_CHILDCARE_LINK} (opens in a new tab)`).toBe(
      web.TAX_TRAP_COPY.childcareSource,
    );
    const component = readFileSync(new URL("TaxTrapCalculator.tsx", TAX_TRAP_DIR), "utf8");
    expect(component).toContain(`const CHILDCARE_URL = "${m.TAX_TRAP_CHILDCARE_URL}";`);
    expect(m.taxTrapFactLine(100_000)).toBe(web.factLine("£100,000"));
    expect(m.taxTrapTaperNote(100_000, 125_140)).toBe(
      `${web.taperNote("£100,000")} ${web.taperRange("£100,000", "£125,140")}`,
    );
    expect(m.taxTrapChildcareStatus(105_000, true, 100_000)).toBe(
      web.childcareStatus("£105,000", true),
    );
    expect(m.taxTrapChildcareStatus(95_000, false, 100_000)).toBe(
      web.childcareStatus("£95,000", false),
    );
    expect(m.taxTrapAnnouncement(10_000, 3800, 10_000)).toBe(
      pensionPreviewSentence("£10,000", "£3,800", "£10,000"),
    );
    expect(m.TAX_ASSUMPTIONS).toEqual(ASSUMPTION_COPY);
    expect(m.NOT_CONFIRMED).toBe(DELTA_PANEL_COPY.notConfirmed);
  });

  it("pay rise: every word, the deductions, the pension sentence and the announcement", async () => {
    const m = await load();
    const web = await loadPayRise();
    expectSubset(m.PAY_RISE, web.EXPLORER_COPY);
    expect(Object.keys(m.PAY_RISE)).toHaveLength(15);
    expect(m.PAY_RISE_HOUSEHOLD).toEqual(web.HOUSEHOLD_CHILD_BENEFIT_COPY);
    expect(m.TAX_TRAP_REGIONS).toEqual(web.EXPLORER_COPY.regionOptions);
    expect(m.PAY_RISE_PENSION_METHODS).toEqual(web.EXPLORER_COPY.pensionMethodOptions);
    // Same order as web's, so the options list in web's order.
    expect(Object.keys(m.PAY_RISE_PENSION_METHODS)).toEqual(
      Object.keys(web.EXPLORER_COPY.pensionMethodOptions),
    );
    expect(m.PAY_RISE_PLAN_LABELS).toEqual(web.STUDENT_LOAN_PLAN_LABELS);
    expectSubset(m.DEDUCTIONS, web.DELTA_PANEL_COPY);
    expect(m.DEDUCTION_ROWS).toEqual(web.DELTA_TABLE_ROWS);
    expect(m.payRisePensionSentence(1000, 720, 1000, 0)).toBe(
      web.pensionPreviewSentence("£1,000", "£720", "£1,000"),
    );
    expect(m.payRisePensionSentence(1000, 611.8, 1000, 2)).toBe(
      web.pensionPreviewSentence("£1,000.00", "£611.80", "£1,000.00"),
    );
    expect(m.payRiseAnnouncement(720, 0)).toBe(web.liveTakeHomeMessage("£720"));
    expect(m.payRiseAnnouncement(611.8, 2)).toBe(web.liveTakeHomeMessage("£611.80"));
    // Mobile only: the line opened from Pay. Neither app has a chart (owner, 18 December 2026).
    expect(m).not.toHaveProperty("PAY_RISE_CHART_ON_WEBSITE");
    expect(m.PAY_RISE_FROM_PAY).toBe(
      "This starts from your saved pay details. Nothing you change here is saved.",
    );
  });
});
