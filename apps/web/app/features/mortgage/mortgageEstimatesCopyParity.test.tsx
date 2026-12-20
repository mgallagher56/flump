// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";

/**
 * The mobile Mortgage estimates screen says what web's `/app/mortgage-estimates` says (E12 S22,
 * plan 9.10h). The app keeps its words in `apps/mobile/src/copy/mortgageEstimates.ts`; this test,
 * run by web's suite so a web-only change fails at once, pins them to web's container and
 * components. The mobile file sits outside this project, so it is loaded by path (as
 * `mortgageCopyParity.test.tsx`). The one mobile-only wording is ruling 3's: salary is saved on Income
 * in the app, so where web says Profile the app says Income.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobileEstimates {
  ESTIMATES: Words;
  SAVED: Words;
  DETAILS: Words;
  ZONE: Words;
  PAYMENT: Words;
  DEPOSIT: Words;
  INCOME: Words;
  RATE_NEW_LOAN: Words;
  STAMP_DUTY: Words;
  stampDutyLabel(taxLabel: string): string;
  stampDutyDates(ratesEffectiveFrom: string, sourcesCheckedOn: string): string;
  stampDutyAnnouncement(label: string, figure: string): string;
  aMonth(amount: number): string;
  housingFactValue(monthly: number, estimated: boolean): string;
  bandHelper(low: number, high: number, month: string): string;
  staleNotice(month: string): string;
  paymentNote(termYears: number): string;
  spanText(
    span: { kind: "one"; value: number } | { kind: "range"; low: number; high: number },
  ): string;
  depositLabel(depositGbp: number): string;
  depositValue(row: {
    depositGbp: number;
    propertyPrice: { kind: "one"; value: number } | { kind: "range"; low: number; high: number };
    loanToValuePct: { kind: "one"; value: number } | { kind: "range"; low: number; high: number };
  }): string;
  incomeNote(incomeGbp: number, low: number, high: number): string;
}

const load = async () => {
  const words: MobileEstimates = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/mortgageEstimates.ts", MOBILE_SRC))
  );
  return words;
};

// JSX text may escape an apostrophe as &apos; (react/no-unescaped-entities); it renders the same.
const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("&apos;", "'");
/** JSX text wraps across lines: compare with runs of white space as one space. */
const flat = (text: string) => text.replaceAll(/\s+/g, " ");
const container = source("../../containers/mortgage/MortgageEstimatesContainer.tsx");
const summary = source("./components/HousingRoomSummary/HousingRoomSummary.tsx");
const payment = source("./components/LoanFromPaymentTool/LoanFromPaymentTool.tsx");
const income = source("./components/IncomeMultipleTool/IncomeMultipleTool.tsx");
const rateChange = source("./components/RateChangeTool/RateChangeTool.tsx");
const stampDuty = source("./components/StampDutyEstimate/StampDutyEstimate.tsx");

describe("the mobile Mortgage estimates screen says what web's page says", () => {
  it("the header, the hero and the strip of three", async () => {
    const { ESTIMATES: e, SAVED: s } = await load();
    expect(container).toContain(`title="${e.title}"`);
    expect(container).toContain(`description="${e.description}"`);
    expect(container).toContain(`label="${s.hero}"`);
    expect(container).toContain(`aria-label="${s.hero}"`);
    expect(container).toContain(`explain="${s.heroExplain}"`);
    expect(container).toContain(`label="${s.takeHome}"`);
    expect(container).toContain(`label="${s.essentials}"`);
    expect(container).toContain(`label="${s.debts}"`);
    // Ruling 3: web's prompt with Income in place of Profile (Settings until the Profile page split),
    // nothing else changed.
    expect(container).toContain(
      `emptyPrompt="${s.heroEmptyPrompt.replace("in Income", "in Profile")}"`,
    );
    expect(s.heroEmptyPrompt).toContain("Add your salary in Income");
  });

  it("Your details: the heading, the switches, the housing fact and the missing prompt", async () => {
    const m = await load();
    const d = m.DETAILS;
    expect(summary).toContain(`>\n            ${d.title}\n`);
    expect(flat(summary)).toContain(d.subtitle);
    expect(summary).toContain(`label="${d.savings}"`);
    expect(summary).toContain(`label="${d.otherSpending}"`);
    expect(summary).toContain(`rent: "${d.rent}"`);
    expect(summary).toContain(`mortgage: "${d.mortgage}"`);
    expect(summary).toContain(`housing: "${d.housing}"`);
    expect(summary).toContain("{formatCurrency(room.plannedSavings)} a month");
    expect(m.aMonth(300)).toBe("£300 a month");
    expect(summary).toContain('{housingFact.estimated ? " (estimate)" : ""}');
    expect(m.housingFactValue(1250, true)).toBe("£1,250 a month (estimate)");
    expect(m.housingFactValue(950, false)).toBe("£950 a month");
    // Ruling 3: Income in place of Profile, in the sentence and the button.
    expect(flat(summary)).toContain(d.missing.replace("in Income", "in Profile"));
    expect(summary).toContain("Open Profile\n");
    expect(d.openPay).toBe("Open Income");
    expect(summary).toContain(`${d.openBudget}\n`);
  });

  it("the rate change link in place of the If rates change tab (choice F)", async () => {
    const { ESTIMATES } = await load();
    expect(flat(container)).toContain(ESTIMATES.rateChangeLink);
    expect(container).toContain('to="/app/mortgage?tool=rate-change"');
  });

  it("the zone and its tool names", async () => {
    const { ZONE: z } = await load();
    expect(container).toContain(`title="${z.title}"`);
    expect(container).toContain(`intro="${z.intro}"`);
    expect(container).toContain(`aria-label="${z.tools}"`);
    expect(container).toContain(`{ value: "from-payment", label: "${z.fromPayment}" }`);
    expect(container).toContain(`{ value: "from-income", label: "${z.fromIncome}" }`);
    // Web's rate change moved to Mortgage (spec choice F, parity log 9 Dec 2026); the app's tab
    // goes in its own slice.
    expect(container).not.toContain('value: "rate-change"');
    // The lead is web's badge with a full stop, only while a tax figure shows.
    expect(container).toContain(
      "lead={showsStampDuty ? `${DELTA_PANEL_COPY.unverifiedBadge}.` : undefined}",
    );
    expect(z.unverifiedLead).toBe("Unverified estimate.");
  });

  it("If rates change: the new-loan mode's two fields", async () => {
    const { RATE_NEW_LOAN: r } = await load();
    // The app's tab still uses the tool's new-loan mode; web's page no longer does.
    expect(container).not.toContain('mode="new-loan"');
    expect(rateChange).toContain(`label="${r.loan}"`);
    expect(rateChange).toContain(`label="${r.rate}"`);
  });

  it("Stamp duty estimate: every word of web's section", async () => {
    const m = await load();
    const d = m.STAMP_DUTY;
    expect(stampDuty).toContain(`Stamp duty estimate\n`);
    expect(d.drawer).toBe("Stamp duty estimate");
    expect(flat(stampDuty)).toContain(d.basis);
    expect(stampDuty).toContain(`<FormField label="${d.price}">`);
    expect(stampDuty).toContain(`legend="${d.place}"`);
    expect(stampDuty).toContain(`{ value: "ENGLAND_NI", label: "${d.englandNi}" }`);
    expect(stampDuty).toContain(`{ value: "SCOTLAND", label: "${d.scotland}" }`);
    expect(stampDuty).toContain(`{ value: "WALES", label: "${d.wales}" }`);
    expect(stampDuty).toContain(`legend="${d.firstTimeBuyer}"`);
    expect(stampDuty).toContain(`hint="${d.firstTimeBuyerHint}"`);
    expect(stampDuty).toContain(`{ value: "yes", label: "${d.yes}" }`);
    expect(stampDuty).toContain(`{ value: "no", label: "${d.no}" }`);
    expect(stampDuty).toContain(`price: "${d.promptPrice}"`);
    expect(stampDuty).toContain(`place: "${d.promptPlace}"`);
    expect(stampDuty).toContain(`rate: "${d.promptRate}"`);
    expect(stampDuty).toContain(`"first-time-buyer": "${d.promptFirstTimeBuyer}"`);
    expect(stampDuty).toContain(`low: "${d.shortLow}"`);
    expect(stampDuty).toContain(`high: "${d.shortHigh}"`);
    expect(flat(stampDuty)).toContain(d.notIncluded);
    expect(stampDuty).toContain("`Estimated ${view.taxLabel}`");
    expect(m.stampDutyLabel("Land Transaction Tax")).toBe("Estimated Land Transaction Tax");
    expect(flat(stampDuty)).toContain(
      'Rates in effect from {view.ratesEffectiveFrom}. Sources checked on{" "} {view.sourcesCheckedOn}.',
    );
    expect(m.stampDutyDates("1 April 2025", "22 November 2026")).toBe(
      "Rates in effect from 1 April 2025. Sources checked on 22 November 2026.",
    );
    expect(stampDuty).toContain("`Illustration: ${lineLabel} ${figure}`");
    expect(m.stampDutyAnnouncement("Estimated stamp duty", "~£5,000")).toBe(
      "Illustration: Estimated stamp duty ~£5,000",
    );
  });

  it("From a monthly payment: the result, prompts, fields, helpers and note", async () => {
    const m = await load();
    const p = m.PAYMENT;
    expect(payment).toContain(`label="${p.result}"`);
    expect(payment).toContain(`payment: "${p.promptPayment}"`);
    expect(payment).toContain(`"above-90": "${p.promptAbove90}"`);
    expect(payment).toContain(`"rate-or-deposit": "${p.promptRateOrDeposit}"`);
    expect(payment).toContain(`label="${p.payment}"`);
    expect(payment).toContain(`label="${p.rate}"`);
    expect(payment).toContain(`label="${p.term}"`);
    expect(payment).toContain(`unitSuffix=" ${p.termUnit}"`);
    expect(payment).toContain(`? "${p.above90}"`);
    expect(payment).toContain(`: "${p.oneRate}"`);
    expect(payment).toContain(
      "`Using ${rateFormat.format(matchedBand.lowAnnualRatePct)}% to ${rateFormat.format(matchedBand.highAnnualRatePct)}%. Assumption: rates seen in ${rateTableMonth} for this loan to value. You can change it.`",
    );
    expect(m.bandHelper(4.15, 4.6, "November 2026")).toBe(
      "Using 4.15% to 4.6%. Assumption: rates seen in November 2026 for this loan to value. You can change it.",
    );
    expect(flat(payment)).toContain(
      "These rates are from {rateTableMonth}, more than six months ago. You can type a current rate.",
    );
    expect(m.staleNotice("November 2026")).toBe(
      "These rates are from November 2026, more than six months ago. You can type a current rate.",
    );
    expect(payment).toContain(
      "`Repayment mortgage over ${rateFormat.format(termYears)} years, one rate for the whole term, no fees.`",
    );
    expect(m.paymentNote(235 / 12)).toBe(
      "Repayment mortgage over 19.58 years, one rate for the whole term, no fees.",
    );
  });

  it("the deposit drawer and the deposit row, the same in both tools", async () => {
    const m = await load();
    const d = m.DEPOSIT;
    for (const tool of [payment, income]) {
      expect(tool).toContain(`Deposit and buying costs\n`);
      expect(d.drawer).toBe("Deposit and buying costs");
      expect(tool).toContain(`<FormField label="${d.deposit}">`);
      expect(tool).toContain(`label="${d.buyingCosts}"`);
      expect(tool).toContain(`hint="${d.buyingCostsHint}"`);
      expect(tool).toContain("label: `With a ${formatCurrency(row.depositGbp)} deposit`,");
    }
    expect(m.depositLabel(40_000)).toBe("With a £40,000 deposit");
    expect(payment).toContain(
      "`Property price ${estimateSpanText(row.propertyPrice, wholePoundsText)}, loan to value ${row.loanToValuePct.value}%`",
    );
    expect(payment).toContain(
      "`Property price ${estimateSpanText(row.propertyPrice, wholePoundsText)}, loan to value ${row.loanToValuePct.low}% to ${row.loanToValuePct.high}%`",
    );
    expect(
      m.depositValue({
        depositGbp: 40_000,
        propertyPrice: { kind: "one", value: 211_059 },
        loanToValuePct: { kind: "one", value: 81 },
      }),
    ).toBe("Property price ~£211,000, loan to value 81%");
    expect(
      m.depositValue({
        depositGbp: 40_000,
        propertyPrice: { kind: "range", low: 208_400, high: 214_600 },
        loanToValuePct: { kind: "range", low: 81, high: 81 },
      }),
    ).toBe("Property price ~£208,000 to ~£215,000, loan to value 81% to 81%");
  });

  it("From income: the result, prompt, fields, assumption and note", async () => {
    const m = await load();
    const i = m.INCOME;
    expect(income).toContain(`label="${i.result}"`);
    expect(income).toContain(`emptyPrompt="${i.prompt}"`);
    expect(income).toContain(`label="${i.primary}"`);
    expect(income).toContain(`label="${i.second}"`);
    expect(income).toContain(`>${i.multiples}</span>`);
    expect(income).toContain(`aria-label="${i.low}"`);
    expect(income).toContain(`aria-label="${i.high}"`);
    expect(flat(income)).toContain(i.hint);
    expect(income).toContain(
      "`Based on ${formatCurrency(view.note.incomeGbp)} yearly income at ${multipleFormat.format(view.note.lowMultiple)} to ${multipleFormat.format(view.note.highMultiple)} times income.`",
    );
    expect(m.incomeNote(52_000, 4, 4.5)).toBe(
      "Based on £52,000 yearly income at 4 to 4.5 times income.",
    );
    expect(m.spanText({ kind: "range", low: 208_000, high: 234_000 })).toBe(
      "~£208,000 to ~£234,000",
    );
  });
});
