// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { equityShareSubline } from "./components/HomeEquityLine/HomeEquityLine";
import {
  OVERPAYMENT_ERC_NOTE,
  overpayEmptyPrompt,
} from "./components/OverpaymentSimulator/OverpaymentSimulator";

/**
 * The mobile Mortgage screen says what web's Mortgage page says (E12 S11, plan 9.10c). The app
 * keeps its words in `apps/mobile/src/copy/mortgage.ts`; this test, run by web's suite so a
 * web-only change fails at once, pins them to web's own constants, functions and inline words. The
 * mobile file sits outside this project, so it is loaded by path (as `budgetCopyParity.test.tsx`).
 * Where a web link opens a page the app does not have, the app's words are web's with "on the
 * website". The one mobile-only sentence is the overpay prompt, since the app has a typed amount
 * in place of web's slider.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobileMortgage {
  MORTGAGE: Words;
  FIGURES: Words;
  FIXED_RATE: Words;
  DETAILS: Words;
  ZONE: Words;
  STARTING: Words;
  OVERPAY: Words;
  RATE_CHANGE: Words;
  COST: Words;
  ADD_DETAILS: string;
  BTL_PROPERTIES_ON_WEBSITE: string;
  BTL_OVERVIEW: Words;
  btlPropertyCount(count: number): string;
  grossYieldLine(yieldPct: number): string;
  accountOption(name: string | null | undefined, balance: number): string;
  emptyWords(kind: "btl" | "none" | "noAccount"): Words;
  partialPrompt(isBtl: boolean, missing: ReadonlyArray<string>): string;
  savedLine(
    lastUpdated:
      | { kind: "day"; iso: string }
      | { kind: "month"; year: number; month: number }
      | null,
  ): string;
  equityShareSubline(
    home: number | null,
    mortgage: number | null,
    hasMortgage: boolean,
  ): string | null;
  zoneAnnouncement(withOverpayment: number, overpayment: number): string;
  zoneSummaryModified(announcement: string): string;
  zoneSummarySaved(loan: number, rate: number, termYears: number): string;
  overpayEmptyPrompt(loan: number, rate: number, term: number): string;
  overpayOutcome(reduced: boolean, principalReduced: number, monthsSaved: number): string;
  rateAssumption(rate: number): string;
  overpayNote(savedEstimate: number, rate: number): string;
  overpaySummary(input: {
    overpayment: number;
    savedEstimate: number;
    interestSaved: number;
    monthsSaved: number;
    interestOnly: boolean;
    loanAmount: number;
    totalMonths: number;
  }): string;
  overpayTableCaption(hasOverpayment: boolean): string;
  rateChangeBasis(
    loan: number,
    rate: number,
    fixEnd: { date: string; ended: boolean; monthsRemaining: number } | null,
  ): string;
  paymentAt(rate: number): string;
  rateChangeNote(input: {
    fixEndDate: string | null;
    balanceAtFixEnd: number | null;
    termYears: number | null;
    interestOnly: boolean;
  }): string | undefined;
  higherLabel(rate: number, delta: number): string;
  lowerLabel(rate: number, delta: number): string;
  higherValue(payment: number, change: number): string;
  lowerValue(payment: number, change: number, same: boolean): string;
  interestShare(percent: number): string;
  loanLegend(interestOnly: boolean, loan: number): string;
  interestLegend(interest: number): string;
}

const load = async () =>
  (await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/mortgage.ts", MOBILE_SRC))
  )) as MobileMortgage;

// JSX text may escape an apostrophe as &apos; (react/no-unescaped-entities); it renders the same.
const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("&apos;", "'");
const container = source("../../containers/mortgage/MortgageContainer.tsx");
const alerts = source("./components/MortgageAlerts/MortgageAlerts.tsx");
const summary = source("./components/MortgageSummary/MortgageSummary.tsx");
const overpay = source("./components/OverpaymentSimulator/OverpaymentSimulator.tsx");
const rateChange = source("./components/RateChangeTool/RateChangeTool.tsx");
const inputs = source("./components/MortgageScenarioInputs/MortgageScenarioInputs.tsx");
const tracker = source("./components/MortgageTracker/MortgageTracker.tsx");
const editDialog = source("./components/MortgageEditDialog/MortgageEditDialog.tsx");
const btl = source("./components/BtlOverview/BtlOverview.tsx");

describe("the mobile Mortgage screen says what web's Mortgage page says", () => {
  it("the header, the tabs, Mortgage estimates and the account choice", async () => {
    const { MORTGAGE: m, accountOption } = await load();
    expect(container).toContain(`title="${m.title}"`);
    expect(container).toContain(`: "${m.description}"`);
    expect(container).toContain(`${m.estimates}\n`);
    expect(container).toContain(`aria-label="${m.propertyType}"`);
    expect(container).toContain(`{ value: "residential", label: "${m.residential}" }`);
    expect(container).toContain(`{ value: "btl", label: "${m.btl}" }`);
    expect(editDialog).toContain(`<FormField label="${m.account}">`);
    expect(editDialog).toContain(
      'label: `${account.name ?? "Mortgage"} (${formatCurrency(Math.abs(account.balance ?? 0))})`',
    );
    expect(accountOption("Residential mortgage", 186_000)).toBe("Residential mortgage (£186,000)");
    expect(accountOption(null, 30_000)).toBe("Mortgage (£30,000)");
  });

  it("the three empty wordings", async () => {
    const { emptyWords } = await load();
    for (const kind of ["btl", "none", "noAccount"] as const) {
      const w = emptyWords(kind);
      expect(container).toContain(`"${w.title}"`);
      expect(container).toContain(`"${w.description}"`);
      expect(container).toContain(`"${w.action}"`);
    }
  });

  it("the partial state: its labels, its prompt and its button", async () => {
    const m = await load();
    for (const label of [
      m.FIGURES.balance,
      m.FIGURES.payment,
      m.FIGURES.rate,
      m.FIGURES.yearsLeft,
    ]) {
      expect(container).toContain(`label: "${label}"`);
    }
    expect(m.partialPrompt(false, ["years left"])).toBe(
      "Add your years left to see when the term ends and what overpaying would change",
    );
    expect(m.partialPrompt(true, ["balance", "interest rate"])).toBe(
      "Add your buy to let mortgage balance and interest rate to see your monthly payment and what overpaying would change",
    );
    expect(container).toContain(
      "`Add your buy to let mortgage ${formatList(missingMortgageDetails)} to see your monthly payment and what overpaying would change`",
    );
    expect(container).toContain(
      "`Add your ${formatList(missingMortgageDetails)} to see when the term ends and what overpaying would change`",
    );
    expect(container).toContain(`>${m.ADD_DETAILS}</Button>`);
  });

  it("the hero and the strip of three: labels, explanations and empty actions", async () => {
    const { FIGURES: f } = await load();
    expect(container).toContain(`label="${f.payment}"`);
    expect(container).toContain(`label="${f.balance}"`);
    expect(container).toContain(`emptyPrompt="${f.heroEmptyPrompt}"`);
    expect(container).toContain(`${f.addBalance}\n`);
    expect(container).toContain(`"${f.jointBalance}"`);
    expect(container).toContain(`subtext="${f.estimate}"`);
    expect(container).toContain(`? "${f.paymentExplainBtl}"`);
    expect(container).toContain(`: "${f.paymentExplain}"`);
    expect(container).toContain(`${f.editDetails}\n`);
    expect(container).toContain(`label="${f.rate}"`);
    expect(container).toContain(`label="${f.ltv}"`);
    expect(container).toContain(`? "${f.ltvExplainBtl}"`);
    expect(container).toContain(`: "${f.ltvExplain}"`);
    expect(container).toContain(`${f.addPropertyValue}\n`);
    expect(container).toContain(`${f.addHomeValue}\n`);
    expect(container).toContain(`"${f.ambiguousHome}"`);
    expect(container).toContain(`"${f.ambiguousRental}"`);
  });

  it("the fixed rate line and the buy to let properties", async () => {
    const m = await load();
    expect(alerts.replaceAll(/\s+/g, " ")).toContain(
      `{fixedRateEndSentence(refinanceWarning)} ${m.FIXED_RATE.after}`,
    );
    expect(alerts).toContain(`${m.FIXED_RATE.model}\n`);
    expect(btl).toContain('title="Your buy to let properties"');
    expect(m.BTL_PROPERTIES_ON_WEBSITE).toBe("Your buy to let properties on the website");
  });

  it("the buy to let overview: heading, count, list, yield line and prompt (S22 PR D)", async () => {
    const m = await load();
    const b = m.BTL_OVERVIEW;
    expect(btl).toContain(`title="${b.title}"`);
    expect(btl).toContain(`description="${b.description}"`);
    expect(btl).toContain(`${b.manage}\n`);
    expect(btl).toContain(`? "${b.none}"`);
    expect(btl).toContain(`aria-label="${b.listLabel}"`);
    expect(btl.replaceAll(/\s+/g, " ")).toContain(` ${b.prompt} `);
    expect(btl).toContain('`${count} ${count === 1 ? "property" : "properties"}`');
    expect([m.btlPropertyCount(1), m.btlPropertyCount(2)]).toEqual(["1 property", "2 properties"]);
    expect(btl).toContain("{`Gross yield ${yieldFormat.format(property.yieldPct ?? 0)}%`}");
    expect(btl).toContain("minimumFractionDigits: 1,\n  maximumFractionDigits: 1,");
    // 6 to one decimal place is 6.0; 4.26 is 4.3.
    expect([m.grossYieldLine(6), m.grossYieldLine(4.26)]).toEqual([
      "Gross yield 6.0%",
      "Gross yield 4.3%",
    ]);
  });

  it("Your details: the heading, the facts, the Saved line and the equity share", async () => {
    const m = await load();
    const d = m.DETAILS;
    expect(summary).toContain(`title="${d.title}"`);
    expect(summary).toContain(`description="${d.description}"`);
    expect(summary).toContain(`${d.edit}\n`);
    expect(summary).toContain('Saved{lastUpdated ? `. ${lastUpdated}` : ""}');
    for (const term of [d.type, d.account, d.repaymentType, d.yearsLeft, d.equity]) {
      expect(summary).toContain(`>${term}</dt>`);
    }
    expect(summary).toContain(`"${m.MORTGAGE.btl}" : "${m.MORTGAGE.residential}"`);
    expect(summary).toContain(`"${d.noneLinked}"`);
    expect(summary).toContain(`"${d.repayment}" : "${d.interestOnly}"`);
    expect(container).toContain("`Last updated ${longDate(at.iso)}`");
    expect(container).toContain("`Last updated ${month}`");
    expect(m.savedLine({ kind: "month", year: 2026, month: 11 })).toBe(
      "Saved. Last updated November 2026",
    );
    expect(m.savedLine({ kind: "day", iso: "2026-12-02T10:00:00.000Z" })).toBe(
      "Saved. Last updated 2 December 2026",
    );
    expect(m.savedLine(null)).toBe("Saved");
    for (const [home, mortgage, has] of [
      [50, 50, true],
      [null, null, true],
      [50, null, true],
      [60, null, false],
    ] as const) {
      expect(m.equityShareSubline(home, mortgage, has)).toBe(
        equityShareSubline(home, mortgage, has),
      );
    }
  });

  it("the what-if zone: title, tools, announcement and summaries", async () => {
    const m = await load();
    const z = m.ZONE;
    expect(container).toContain(`title="${z.title}"`);
    expect(container).toContain(`showLabel="${z.show}"`);
    expect(container).toContain(`intro="${z.intro}"`);
    expect(container).toContain(`aria-label="${z.tools}"`);
    expect(container).toContain(`{ value: "overpayment", label: "${z.overpay}" }`);
    expect(container).toContain(`{ value: "rate-change", label: "${z.rateChange}" }`);
    expect(container).toContain(`{ value: "overpay-vs-save", label: "${z.overpayOrSave}" }`);
    expect(z.overpayOrSaveOnWebsite).toBe(`${z.overpayOrSave} on the website`);
    expect(container).toContain(`title="${z.startingFigures}"`);
    expect(container).toContain("`Monthly payment ${formatCurrency(withOverpayment)}${");
    expect(container).toContain(
      "`, including ${formatCurrency(scenarioValues.overpayment)} extra a month`",
    );
    expect(m.zoneAnnouncement(1450, 200)).toBe(
      "Monthly payment £1,450, including £200 extra a month",
    );
    expect(m.zoneAnnouncement(1250, 0)).toBe("Monthly payment £1,250");
    expect(container).toContain("`Your illustration: ${scenarioAnnouncement}.`");
    expect(container).toContain(
      "`Starting from your mortgage of ${formatCurrency(loanAmount)} at ${YEARS_AND_RATE.format(interestRate)}% with ${formatYearsLeft(remainingTerm)} left.`",
    );
    expect(m.zoneSummarySaved(186_000, 4.5, 218 / 12)).toBe(
      "Starting from your mortgage of £186,000 at 4.5% with 18 years 2 months left.",
    );
  });

  it("Starting figures, typed in place of sliders", async () => {
    const { STARTING: s } = await load();
    expect(inputs).toContain(`${s.hint}{" "}`);
    expect(inputs.replaceAll(/\s+/g, " ")).toContain(s.info);
    for (const label of [s.balance, s.rate, s.years, s.months]) {
      expect(inputs).toContain(`label="${label}"`);
    }
    expect(inputs).toContain(`>${s.edited}</p>`);
  });

  it("Overpay: the field, the note, the prompts, the outcomes and the table", async () => {
    const m = await load();
    const o = m.OVERPAY;
    expect(overpay).toContain(`label="${o.extra}"`);
    expect(overpay).toContain(`term="${o.limitsTerm}"`);
    expect(overpay).toContain(`label="${o.limitsLabel}"`);
    expect(o.ercNote).toBe(OVERPAYMENT_ERC_NOTE);
    // Mobile only: a typed amount in place of the slider, so the prompt names that.
    expect(overpay).toContain('emptyPrompt="Move the slider to see what changes"');
    expect(o.emptyPrompt).toBe("Type an amount to see what changes");
    for (const [loan, rate, term] of [
      [0, 0, 0],
      [100, 0, 10],
      [100, 4, 0],
      [100, 4, 10],
    ] as const) {
      expect(m.overpayEmptyPrompt(loan, rate, term)).toBe(overpayEmptyPrompt(loan, rate, term));
    }
    expect(overpay).toContain(`? "${o.lessAtEnd}" : "${o.soonerBy}"`);
    expect(overpay).toContain(`: "${o.samePayoff}"`);
    expect(overpay).toContain("`${formatCurrency(simulation.principalReduced)} less`");
    expect(m.overpayOutcome(true, 12_000, 0)).toBe("£12,000 less");
    expect(m.overpayOutcome(false, 0, 42)).toBe("3 years 6 months");
    expect(m.overpayOutcome(false, 0, 0)).toBe(o.samePayoff);
    expect(overpay).toContain(
      "`Assumes the rate stays at ${formatRate(interestRate)} for the whole term.`",
    );
    expect(m.rateAssumption(4.5)).toBe("Assumes the rate stays at 4.5% for the whole term.");
    expect(overpay).toContain(
      "`Less interest in total (estimate): ${formatEstimate(interestSaved ?? 0)}. ${rateAssumption}`",
    );
    expect(m.overpayNote(18_500, 4.5)).toBe(
      "Less interest in total (estimate): ~£18,500. Assumes the rate stays at 4.5% for the whole term.",
    );
    expect(overpay).toContain(`? "${o.interestPaymentWithExtra}"`);
    expect(overpay).toContain(`: "${o.paymentWithExtra}"`);
    expect(overpay).toContain(
      "`Illustration: overpaying ${formatCurrency(overpayment)} a month means ${formatEstimate(interestSaved)} less interest in total${",
    );
    expect(overpay).toContain("` and the mortgage paid off ${formatDuration(monthsSaved)} sooner`");
    expect(overpay).toContain(
      "`Illustration: the balance owed stays at ${formatCurrency(loanAmount)} for the whole term.`",
    );
    expect(overpay).toContain(
      "`Illustration: the mortgage is paid off over ${standardTermLabel}.`",
    );
    expect(
      m.overpaySummary({
        overpayment: 200,
        savedEstimate: 18_500,
        interestSaved: 18_539,
        monthsSaved: 42,
        interestOnly: false,
        loanAmount: 186_000,
        totalMonths: 218,
      }),
    ).toBe(
      "Illustration: overpaying £200 a month means ~£18,500 less interest in total and the mortgage paid off 3 years 6 months sooner.",
    );
    expect(overpay).toContain(`"${m.overpayTableCaption(true)}"`);
    expect(overpay).toContain(`"${m.overpayTableCaption(false)}"`);
    expect(overpay).toContain(`title="${o.chartTitle}"`);
    expect(overpay).toContain(`>\n            ${o.year}\n`);
    expect(overpay).toContain(`? "${o.noOverpayment}" : "${o.balanceOwed}"`);
    expect(overpay).toContain(`${o.withOverpayment}\n`);
  });

  it("Rate change: the basis, the field, the result and the comparisons", async () => {
    const m = await load();
    const r = m.RATE_CHANGE;
    expect(rateChange).toContain(
      "Starting from {formatCurrency(effectiveLoan)} at {rateFormat.format(effectiveRate)}%",
    );
    expect(rateChange).toContain("`, fixed until ${formatMonthYear(fixFact.date)}`");
    expect(
      m.rateChangeBasis(186_000, 4.5, { date: "2028-07-20", ended: false, monthsRemaining: 20 }),
    ).toBe("Starting from £186,000 at 4.5%, fixed until July 2028.");
    expect(rateChange).toContain(`label="${r.delta}"`);
    expect(rateChange).toContain(`helperText="${r.deltaHint}"`);
    expect(rateChange).toContain(`emptyPrompt="${r.emptyPrompt}"`);
    expect(rateChange).toContain(`: "${r.monthlyPayment}"`);
    expect(rateChange).toContain("`Payment at ${rateFormat.format(rates.baseRatePct)}%`");
    expect(m.paymentAt(4.5)).toBe("Payment at 4.5%");
    expect(rateChange).toContain(
      "`Starting from your estimated balance of ${formatCurrency(Math.round(calculation.balanceAtFixEndGbp))} when your fixed rate ends in ${calculation.fixEndLabel}.`",
    );
    expect(
      m.rateChangeNote({
        fixEndDate: "2028-07-20",
        balanceAtFixEnd: 174_547.34,
        termYears: 18,
        interestOnly: false,
      }),
    ).toBe(
      "Starting from your estimated balance of £174,547 when your fixed rate ends in July 2028.",
    );
    expect(rateChange).toContain(
      '`Over ${rateFormat.format(termYears)} years, ${mortgageType === "interest-only" ? "interest-only" : "repayment"}.`',
    );
    expect(
      m.rateChangeNote({
        fixEndDate: null,
        balanceAtFixEnd: null,
        termYears: 20,
        interestOnly: true,
      }),
    ).toBe("Over 20 years, interest-only.");
    expect(m.higherLabel(5.5, 1)).toBe("Payment at 5.5%, 1 point higher");
    expect(m.lowerLabel(2.5, 2)).toBe("Payment at 2.5%, 2 points lower");
    expect(rateChange).toContain('const deltaUnit = effectiveDelta === 1 ? "point" : "points";');
    expect(rateChange.replaceAll(/\s+/g, " ")).toContain(
      'Payment at {rateFormat.format(rates.higherRatePct)}%,{" "} {rateFormat.format(rates.deltaPct)} {deltaUnit} higher',
    );
    expect(m.higherValue(1343, 93)).toBe("£1,343 (+£93)");
    expect(m.lowerValue(1162, 89, false)).toBe("£1,162 (−£89)");
    expect(m.lowerValue(1251, 0, true)).toBe("£1,251 (£0)");
    expect(rateChange.replaceAll(/\s+/g, " ")).toContain(
      "{shown.lowerSame ? formatCurrency(0) : `\\u2212${formatCurrency(shown.lowerChange)}`}",
    );
  });

  it("the cost details", async () => {
    const m = await load();
    const c = m.COST;
    expect(container).toContain(`title="${c.show}"`);
    for (const label of [c.totalInterest, c.totalPaid, c.loanAtEnd]) {
      expect(tracker).toContain(`>${label}</dt>`);
    }
    expect(tracker).toContain(`${c.empty}\n`);
    expect(tracker).toContain(
      "`${percentFormat.format(interestPercentage)}% of the total is interest`",
    );
    expect(m.interestShare(31.77)).toBe("31.8% of the total is interest");
    expect(tracker).toContain(
      '{isInterestOnly ? "Loan to repay at the end" : "Loan repaid"}:{" "}',
    );
    expect(m.loanLegend(false, 186_000)).toBe("Loan repaid: £186,000");
    expect(tracker).toContain("<span>Interest: {formatCurrency(totalInterest)}</span>");
    expect(m.interestLegend(86_602)).toBe("Interest: £86,602");
  });
});
