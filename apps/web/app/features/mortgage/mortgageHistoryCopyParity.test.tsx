// @vitest-environment node

import { fileURLToPath } from "node:url";
import { selectMortgageHistory } from "@flump/finance-engine";
import type {
  MortgageHistory,
  MortgageHistoryAccount,
  MortgageHistorySource,
} from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  crossoverSentence,
  differenceText,
  historySince,
  MORTGAGE_HISTORY_COPY,
  scheduleSentence,
  signedText,
} from "./components/MortgageRecordedHistory/MortgageRecordedHistory";
import {
  EXAMPLE_CURRENT,
  EXAMPLE_DETAILS,
  EXAMPLE_MORTGAGE,
  EXAMPLE_PROPERTY,
  EXAMPLE_SAVER,
} from "./mortgageHistoryFixtures";

/**
 * The mobile Mortgage page's "Your recorded balances" says what web's says (E30 v2 V3 on the
 * phone). The app keeps those words in `apps/mobile/src/copy/mortgageHistory.ts`; this test, run by
 * web's suite so a web-only change fails at once, pins them to web's own.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Format = (value: number) => string;
interface MobileMortgageHistory {
  MORTGAGE_HISTORY_COPY: Record<string, string>;
  SOURCE_WORDS: Record<MortgageHistorySource, string | undefined>;
  historySince(firstMonth: string): string;
  scheduleSentence(history: MortgageHistory): string;
  differenceText(difference: number, format: Format): string;
  crossoverSentence(history: MortgageHistory): string | null;
  signedText(value: number, format: Format, plus?: boolean): string;
  differenceLabel(month: string): string;
  equityLabel(month: string): string;
  savingsLabel(month: string): string;
  hideLabel(show: string): string;
}

async function mobile(): Promise<MobileMortgageHistory> {
  const words: MobileMortgageHistory = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/mortgageHistory.ts", MOBILE_SRC))
  );
  return words;
}

const whole: Format = (v) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(v);

function history(over: MortgageHistoryAccount = {}, saver = EXAMPLE_SAVER): MortgageHistory {
  const made = selectMortgageHistory({
    accounts: [{ ...EXAMPLE_MORTGAGE, ...over }, EXAMPLE_PROPERTY, EXAMPLE_CURRENT, saver],
    details: EXAMPLE_DETAILS,
    mortgageId: "m1",
    currentMonth: "2026-04",
  });
  if (!made) {
    throw new Error("The example needs two recorded months");
  }
  return made;
}

describe("the mobile recorded balances say what web's say", () => {
  it("the fixed words", async () => {
    const m = await mobile();
    for (const [key, words] of Object.entries(MORTGAGE_HISTORY_COPY)) {
      expect([key, m.MORTGAGE_HISTORY_COPY[key]]).toEqual([key, words]);
    }
    // Web's table captions and column names.
    expect(m.MORTGAGE_HISTORY_COPY.scheduleCaption).toBe("Recorded balance and schedule by month");
    expect(m.MORTGAGE_HISTORY_COPY.equityCaption).toBe(
      "Property value, mortgage balance and equity by month",
    );
    expect(m.MORTGAGE_HISTORY_COPY.savingsCaption).toBe("Savings and mortgage balance by month");
    expect(m.SOURCE_WORDS).toEqual({ recorded: undefined, carried: "Carried", saved: "Saved" });
    expect(m.hideLabel(MORTGAGE_HISTORY_COPY.showEquity)).toBe("Hide equity by month");
  });

  it("the sentences for each schedule, saving and sign", async () => {
    const m = await mobile();
    for (const h of [
      history(),
      history({ interestRate: null }),
      history({ interestRate: null, monthlyContribution: null }),
      history({ repaymentType: "interest-only" }),
      history({}, { ...EXAMPLE_SAVER, balance: 0 }),
    ]) {
      expect(m.scheduleSentence(h)).toBe(scheduleSentence(h));
      expect(m.crossoverSentence(h)).toBe(crossoverSentence(h));
      expect(m.historySince(h.firstMonth)).toBe(historySince(h.firstMonth));
    }
    for (const d of [107.51, -100, 0]) {
      expect(m.differenceText(d, whole)).toBe(differenceText(d, whole));
      expect(m.signedText(d, whole, true)).toBe(signedText(d, whole, true));
      expect(m.signedText(d, whole)).toBe(signedText(d, whole));
    }
    // Web's figure labels, written inline there.
    expect(m.differenceLabel("2026-04")).toBe("Difference in April 2026");
    expect(m.equityLabel("2026-04")).toBe("Equity in April 2026");
    expect(m.savingsLabel("2026-04")).toBe("Savings in April 2026");
  });
});
