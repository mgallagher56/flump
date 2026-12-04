// @vitest-environment node

import { fileURLToPath } from "node:url";
import type { PayoffResult } from "@flump/finance-engine";
import {
  DEBT_SNOWBALL_COPY,
  debtSnowballAnnouncement,
  MORTGAGE_ISA_COPY,
  mortgageIsaAnnouncement,
  OVERDRAFT_COPY,
  overdraftAnnouncement,
  ZERO_PERCENT_COPY,
  ZERO_PERCENT_NOTHING_OWED_ANNOUNCEMENT,
  zeroPercentAnnouncement,
} from "@repo/ui/calculators";
import { TOOLS_INDEX_DESCRIPTION, TOOLS_INDEX_TITLE } from "@repo/ui/tools";
import { describe, expect, it } from "vite-plus/test";

/**
 * The mobile Calculators screens say what web's tools say (E12 S14, plan 9.10f). The app keeps its
 * words in `apps/mobile/src/copy/calculators.ts`; this test, run by web's suite so a web-only
 * change fails at once, pins each one to web's own `*_COPY` constant and announcement. The mobile
 * file sits outside this project, so it is loaded by path (as `savingsCopyParity.test.tsx`). The
 * mobile-only words are the website link to each tool's guide (ruling 3); the index line leaves out
 * "No account needed", since the app is signed in (ruling 1).
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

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
}

const load = async (): Promise<MobileCalculators> => {
  const words: MobileCalculators = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/calculators.ts", MOBILE_SRC))
  );
  return words;
};

/** A web `*_COPY` constant: words, and functions that put figures into words. */
type WebWords = Readonly<Record<string, string | ((...args: never) => string)>>;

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
  it("the list's title, and its line without 'No account needed'", async () => {
    const { CALCULATORS } = await load();
    expect(CALCULATORS.title).toBe(TOOLS_INDEX_TITLE);
    expect(`${CALCULATORS.description} No account needed.`).toBe(TOOLS_INDEX_DESCRIPTION);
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
});
