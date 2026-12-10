// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PayExtraOutcome } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { ESTIMATE_EXPLAIN, PROMO_REVERT_ASSUMED_LINE } from "./components/DebtSummary/DebtSummary";

/**
 * The mobile Debt screen says what web's Debt page says (E12 S11, plan 9.10c). The app keeps its
 * words in `apps/mobile/src/copy/debt.ts`; this test, run by web's suite so a web-only change fails
 * at once, pins them to web's own constants and inline words. The mobile file sits outside this
 * project, so it is loaded by path (as `budgetCopyParity.test.tsx`). Where a web link opens a page
 * the app does not have, the app's words are web's with "on the website". The one mobile-only
 * sentence is the what-if's prompt, since the app has a typed amount in place of web's slider.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobileDebt {
  DEBT: Words;
  DEBT_EMPTY: Words;
  SUMMARY: Words;
  LIST: Words;
  ZONE: Words;
  PAY_EXTRA: Words;
  DEBT_LINKS: Words;
  ORDERS: ReadonlyArray<{ value: string; label: string; hint: string }>;
  PROMO_REVERT_ASSUMED_LINE: string;
  overdrawnCurrentSentence(count: number, amount: number): string;
  acrossDebts(count: number): string;
  payingCaption(estimated: boolean): string;
  addRatePrompt(missing: number, debts: number): string;
  debtRowDetail(debt: {
    type?: string;
    aprKnown?: boolean;
    creditLimitGbp?: number;
    promoAprExpiryDate?: string;
  }): string;
  editDebt(name: string): string;
  zoneNoticeLead(noBudget: boolean, aprUnknown: boolean): string | undefined;
  debtHeadline(date: string, interest: number): string;
  zoneSummaryModified(extra: number, headline: string): string;
  zoneSummarySaved(total: number, minimums: number): string;
  leftOverLabel(amount: number): string;
  payExtraFigure(outcome: PayExtraOutcome): { leadIn?: string; figure: string };
  interestCompared(less: number): string;
  payExtraSummary(months: number, interest: number, orderLabel: string): string;
}

const load = async () =>
  (await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/debt.ts", MOBILE_SRC))
  )) as MobileDebt;

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const container = source("../../containers/debt/DebtContainer.tsx");
const summary = source("./components/DebtSummary/DebtSummary.tsx");
const list = source("./components/DebtAccountsList/DebtAccountsList.tsx");
const payExtra = source("./components/PayExtraTool/PayExtraTool.tsx");

describe("the mobile Debt screen says what web's Debt page says", () => {
  it("the page header, the add button and the empty state", async () => {
    const { DEBT, DEBT_EMPTY } = await load();
    expect(container).toContain(`title="${DEBT.title}"`);
    expect(container).toContain(`? "${DEBT.description}"`);
    expect(container).toContain(`${DEBT.addDebt}\n`);
    expect(container).toContain(`title="${DEBT_EMPTY.title}"`);
    expect(container).toContain(`description="${DEBT_EMPTY.description}"`);
  });

  it("the overdrawn sentence under the empty state, both counts", async () => {
    const m = await load();
    expect(m.overdrawnCurrentSentence(1, 350)).toBe(
      'Your current account is £350 below zero. That is counted in "What you owe" on Home.',
    );
    expect(m.overdrawnCurrentSentence(2, 1200)).toBe(
      'Your current accounts are £1,200 below zero in total. That is counted in "What you owe" on Home.',
    );
    expect(container).toContain(
      '`Your current account is ${amount} below zero. That is counted in "What you owe" on Home.`',
    );
    expect(container).toContain(
      '`Your current accounts are ${amount} below zero in total. That is counted in "What you owe" on Home.`',
    );
  });

  it("the hero, the strip, its prompt and the assumed rate line", async () => {
    const m = await load();
    const s = m.SUMMARY;
    expect(summary).toContain(`label="${s.total}"`);
    expect(summary).toContain(
      'subline={`Across ${debtCount} ${debtCount === 1 ? "debt" : "debts"}`}',
    );
    expect(m.acrossDebts(1)).toBe("Across 1 debt");
    expect(m.acrossDebts(3)).toBe("Across 3 debts");
    expect(summary).toContain(`label="${s.debtFree}"`);
    expect(summary).toContain(`subtext="${s.estimate}"`);
    expect(summary).toContain(`"${s.notPaidOff}"`);
    expect(s.estimateExplain).toBe(ESTIMATE_EXPLAIN);
    expect(summary).toContain(`label="${s.paying}"`);
    expect(summary).toContain(`? "${s.payingExplainEstimated}"`);
    expect(summary).toContain(`: "${s.payingExplain}"`);
    expect(summary).toContain(
      'subtext={`Minimum payments${minimumEstimated ? ", some are estimates" : ""}`}',
    );
    expect(m.payingCaption(true)).toBe("Minimum payments, some are estimates");
    expect(m.payingCaption(false)).toBe("Minimum payments");
    expect(summary).toContain(`? "${m.addRatePrompt(1, 1)}"`);
    expect(m.addRatePrompt(2, 3)).toBe("Add the rate for 2 debts to see your debt-free date");
    expect(summary).toContain(
      '`Add the rate for ${missingAprCount} ${missingAprCount === 1 ? "debt" : "debts"} to see your debt-free date`',
    );
    expect(summary).toContain(`${s.addRate}\n`);
    expect(m.PROMO_REVERT_ASSUMED_LINE).toBe(PROMO_REVERT_ASSUMED_LINE);
  });

  it("Your debts: the heading, the sentence, the row detail and the drawer", async () => {
    const m = await load();
    expect(list).toContain(`title="${m.LIST.title}"`);
    // Mobile's row is the edit link, with no Edit control, so its sentence names the debt instead
    // (coordinator, 3 Dec 2026; deviation C4). Web keeps its own.
    expect(list).toContain(
      'description="Select edit on a debt to see or change its rate and minimum payment."',
    );
    expect(m.LIST.description).toBe("Select a debt to see or change its rate and minimum payment.");
    expect(list).toContain(`<span>${m.LIST.rateNotAdded}</span>`);
    expect(list).toContain(`closedLabel="${m.LIST.showAll}"`);
    expect(list).toContain(`openLabel="${m.LIST.hideRest}"`);
    for (const [type, label] of [
      ["credit_card", "Credit card"],
      ["loan", "Personal loan"],
      ["overdraft", "Overdraft"],
      ["bnpl", "Buy now, pay later"],
      ["car_finance", "Car finance or HP"],
      ["other", "Other"],
    ] as const) {
      expect(list).toContain(`${type}: "${label}"`);
      expect(m.debtRowDetail({ type })).toBe(label);
    }
    expect(
      m.debtRowDetail({
        type: "credit_card",
        aprKnown: false,
        creditLimitGbp: 3000,
        promoAprExpiryDate: "2027-01-01",
      }),
    ).toBe("Credit card · Rate not added · Limit £3,000 · 0% until 1 Jan 2027");
    expect(list).toContain(
      "`Limit ${formatCurrency(debt.creditLimitGbp, { maximumFractionDigits: 0 })}`",
    );
    expect(list).toContain("`0% until ${formatPromoDate(debt.promoAprExpiryDate)}`");
    expect(list).toContain("aria-label={`Edit ${debt.name}`}");
    expect(m.editDebt("Car loan")).toBe("Edit Car loan");
  });

  it("the what-if zone: title, show label, notice leads and summaries", async () => {
    const m = await load();
    const z = m.ZONE;
    expect(container).toContain(`title="${z.title}"`);
    expect(container).toContain(`showLabel="${z.show}"`);
    expect(container).toContain(`intro="${z.intro}"`);
    expect(container).toContain(`"${z.noBudgetLead}"`);
    expect(container).toContain(`"${z.aprLead}"`);
    expect(m.zoneNoticeLead(true, true)).toBe(`${z.noBudgetLead} ${z.aprLead}`);
    expect(m.zoneNoticeLead(false, false)).toBeUndefined();
    expect(container).toContain(
      "`debt-free by ${outcome.debtFreeDate}, total interest ${formatCurrency(outcome.totalInterest)}`",
    );
    expect(m.debtHeadline("January 2030", 1234)).toBe(
      "debt-free by January 2030, total interest £1,234",
    );
    expect(container).toContain(
      "`Your illustration: ${formatCurrency(extraPayment)} extra a month, ${debtHeadline}.`",
    );
    expect(m.zoneSummaryModified(100, "x")).toBe("Your illustration: £100 extra a month, x.");
    expect(container).toContain(
      "`Starting from your debts of ${formatCurrency(totalDebt)} and minimum payments of ${formatCurrency(totalMin)} a month.`",
    );
    expect(m.zoneSummarySaved(9600, 305)).toBe(
      "Starting from your debts of £9,600 and minimum payments of £305 a month.",
    );
  });

  it("pay extra: the field, the left over, the orders and the result's words", async () => {
    const m = await load();
    const p = m.PAY_EXTRA;
    expect(payExtra).toContain(`label="${p.extra}"`);
    expect(payExtra).toContain(`${p.extraInfo}\n`);
    expect(payExtra).toContain(`${p.setUpBudget}\n`);
    expect(payExtra).toContain("Use the {formatCurrency(leftOver)} left over");
    expect(m.leftOverLabel(135)).toBe("Use the £135 left over");
    expect(payExtra).toContain(`aria-label="${p.order}"`);
    expect(payExtra).toContain(`"${p.sameResult}"`);
    for (const order of m.ORDERS) {
      expect(payExtra).toContain(
        `value: "${order.value}",\n    label: "${order.label}",\n    hint: "${order.hint}",`,
      );
    }
    expect(payExtra).toContain(`? "${p.withExtra}" : "${p.atMinimum}"`);
    // Mobile only: a typed amount in place of the slider, so the prompt names that.
    expect(payExtra).toContain('emptyPrompt="Move the slider to see what changes"');
    expect(p.emptyPrompt).toBe("Type an amount to see what changes");
    expect(payExtra).toContain(`{ figure: "${p.notPaidOff}" }`);
    expect(payExtra).toContain(`leadIn: "${p.paidOffIn}"`);
    expect(payExtra).toContain(`leadIn: "${p.debtFree}"`);
    expect(payExtra).toContain(`{ figure: "${p.sameDate}" }`);
    expect(m.payExtraFigure({ kind: "sooner", months: 10 })).toEqual({
      leadIn: "Debt-free",
      figure: "10 months sooner",
    });
    expect(m.payExtraFigure({ kind: "paid-off-in", months: 27 })).toEqual({
      leadIn: "Paid off in",
      figure: "2 years 3 months",
    });
    expect(payExtra).toContain(`? "${p.interestWithExtra}"`);
    expect(payExtra).toContain(`: "${p.interestAtMinimum}"`);
    expect(m.interestCompared(658)).toBe(
      "Interest compared with minimum payments only: £658 less.",
    );
    expect(m.interestCompared(0)).toBe("Interest compared with minimum payments only: no change.");
    expect(payExtra).toContain("`Interest compared with minimum payments only: ${");
    expect(payExtra).toContain('"no change"');
    expect(m.payExtraSummary(27, 812, "Highest rate first")).toBe(
      "Illustration: paid off in 2 years 3 months, £812 interest, paying the highest rate first.",
    );
    expect(payExtra).toContain(
      "`Illustration: paid off in ${formatPayoffDuration(active.months)}, ${formatCurrency(",
    );
    expect(payExtra).toContain(`"${p.summaryNotPaid}"`);
    expect(payExtra).toContain(`title="${p.chartTitle}"`);
    expect(payExtra).toContain(`caption="${p.tableCaption}"`);
    expect(payExtra).toContain(`>Month</Th>`);
    expect(payExtra).toContain(`"${p.debtRemaining}"`);
    expect(payExtra).toContain(`${p.minimumOnly}\n`);
    expect(payExtra).toContain(`"${p.notPaidOffCell}"`);
  });

  it("the two links: compare in the app, the calculators on the website after web's words", async () => {
    const { DEBT_LINKS: l } = await load();
    expect(container).toContain(`${l.compare}\n`);
    expect(container).toContain(`title="${l.calculators}"`);
    expect(l.calculatorsOnWebsite).toBe(`${l.calculators} on the website`);
  });
});
