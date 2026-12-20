import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import { DEPOSIT_SEARCH_MONTHS, monthsToTarget } from "./deposit-timeline.js";

describe("monthsToTarget", () => {
  it("rounds up to whole months", () => {
    expect(monthsToTarget({ target: 20_000, starting: 5000, monthly: 400 })).toEqual({
      status: "months",
      months: 38,
    });
    expect(monthsToTarget({ target: 1200, starting: 0, monthly: 100 })).toEqual({
      status: "months",
      months: 12,
    });
  });

  it("is reached when the starting amount already meets the target", () => {
    expect(monthsToTarget({ target: 10_000, starting: 10_000, monthly: 0 })).toEqual({
      status: "reached",
    });
    expect(monthsToTarget({ target: 10_000, starting: 12_000, monthly: 200 })).toEqual({
      status: "reached",
    });
  });

  it("is not reachable with no monthly saving or a non-finite input", () => {
    for (const monthly of [0, -50, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(monthsToTarget({ target: 10_000, starting: 0, monthly })).toEqual({
        status: "not-reachable",
      });
    }
    expect(monthsToTarget({ target: Number.NaN, starting: 0, monthly: 100 })).toEqual({
      status: "not-reachable",
    });
  });

  it("property: the months found reach the target and one month fewer falls short", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 1, max: 50_000 }),
        (target, starting, monthly) => {
          const r = monthsToTarget({ target, starting, monthly });
          if (starting >= target) {
            return r.status === "reached";
          }
          if (r.status === "not-within") {
            // Past the 600-month cap: even 600 months of saving fall short.
            return starting + 600 * monthly < target;
          }
          if (r.status !== "months") {
            return false;
          }
          return (
            starting + r.months * monthly >= target && starting + (r.months - 1) * monthly < target
          );
        },
      ),
      { seed: 20_261_114, numRuns: 300 },
    );
  });
});

/**
 * An AER whose monthly equivalent is exactly 1%: (1.01^12 - 1) x 100 = 12.6825...%. Built from the
 * 1% so the hand working below can use 1.01 a month. Only the input is computed here.
 */
const ONE_PERCENT_A_MONTH_AER = (1.01 ** 12 - 1) * 100;

describe("monthsToTarget with interest (owner, 20 December 2026)", () => {
  it("a 0% rate gives the old no-interest answer", () => {
    // (20,000 - 5,000) / 400 = 37.5, rounded up: 38 months, as with no rate at all.
    expect(
      monthsToTarget({ target: 20_000, starting: 5000, monthly: 400, annualRatePct: 0 }),
    ).toEqual({ status: "months", months: 38 });
    // A negative or non-finite rate counts no interest either.
    for (const annualRatePct of [-2, Number.NaN]) {
      expect(
        monthsToTarget({ target: 20_000, starting: 5000, monthly: 400, annualRatePct }),
      ).toEqual({ status: "months", months: 38 });
    }
  });

  it("a positive rate shortens the time: 1% a month, 20 months becomes 10", () => {
    // No interest: (12,000 - 10,000) / 100 = 20 months.
    // At 1% a month, interest then the £100 each month: balance after n months is
    // 10,000 x 1.01^n + 100 x (1.01^n - 1) / 0.01 = 20,000 x 1.01^n - 10,000.
    // n = 9: 1.01^9 = 1.093685, so 21,873.71 - 10,000 = 11,873.71, short of 12,000.
    // n = 10: 1.01^10 = 1.104622, so 22,092.44 - 10,000 = 12,092.44, at or above 12,000: 10.
    expect(
      monthsToTarget({
        target: 12_000,
        starting: 10_000,
        monthly: 100,
        annualRatePct: ONE_PERCENT_A_MONTH_AER,
      }),
    ).toEqual({ status: "months", months: 10 });
  });

  it("adds the month's interest before that month's saving, as the forecast does", () => {
    // From £0 at 1% a month with £100 paid in at each month's end: after n months the balance is
    // 100 x (1.01^n - 1) / 0.01. n = 11: 1.01^11 = 1.115668, so £1,156.68, short of £1,160;
    // n = 12: 1.01^12 = 1.126825, so £1,268.25: 12 months. (Paying in before the interest would
    // give 1.01 x 1,156.68 = £1,168.25 at month 11, one month sooner.)
    expect(
      monthsToTarget({
        target: 1160,
        starting: 0,
        monthly: 100,
        annualRatePct: ONE_PERCENT_A_MONTH_AER,
      }),
    ).toEqual({ status: "months", months: 12 });
  });

  it("at 4% AER, £17,600 with £300 a month reaches £20,000 in 7 months, not 8", () => {
    // Monthly rate: 1.04^(1/12) - 1 = 0.0032737. Interest, then £300, each month:
    // 1: 17,600.00 + 57.62 + 300 = 17,957.62
    // 2: 17,957.62 + 58.79 + 300 = 18,316.41
    // 3: 18,316.41 + 59.96 + 300 = 18,676.37
    // 4: 18,676.37 + 61.14 + 300 = 19,037.51
    // 5: 19,037.51 + 62.32 + 300 = 19,399.83
    // 6: 19,399.83 + 63.51 + 300 = 19,763.34 (short)
    // 7: 19,763.34 + 64.70 + 300 = 20,128.04 (reached). No interest: 2,400 / 300 = 8 months.
    expect(
      monthsToTarget({ target: 20_000, starting: 17_600, monthly: 300, annualRatePct: 4 }),
    ).toEqual({ status: "months", months: 7 });
  });

  it("interest alone reaches a target when nothing is saved each month", () => {
    // 10,000 x 1.01^n >= 11,000: 1.01^9 = 1.093685 (10,936.85, short), 1.01^10 = 1.104622
    // (11,046.22): 10 months. Without a rate it is never reached.
    expect(
      monthsToTarget({
        target: 11_000,
        starting: 10_000,
        monthly: 0,
        annualRatePct: ONE_PERCENT_A_MONTH_AER,
      }),
    ).toEqual({ status: "months", months: 10 });
    expect(monthsToTarget({ target: 11_000, starting: 10_000, monthly: 0 })).toEqual({
      status: "not-reachable",
    });
    // Nothing to grow and nothing saved: never reached, whatever the rate.
    expect(monthsToTarget({ target: 1000, starting: 0, monthly: 0, annualRatePct: 4 })).toEqual({
      status: "not-reachable",
    });
  });

  it("a negative monthly saving counts as nothing saved, so only interest grows it", () => {
    // -£50 a month is held at £0: 10,000 x 1.01^n >= 11,000 at n = 10 (worked above). Saving
    // -£50 instead would leave 10,000 x 1.01 - 50 = 10,050 after a month, so later.
    expect(
      monthsToTarget({
        target: 11_000,
        starting: 10_000,
        monthly: -50,
        annualRatePct: ONE_PERCENT_A_MONTH_AER,
      }),
    ).toEqual({ status: "months", months: 10 });
  });

  it("with interest, a target met in the cap's last month is within it", () => {
    // 10 months at 1% a month from £10,000 to £11,000 (worked above): a 10-month cap holds it,
    // a 9-month cap does not.
    const input = {
      target: 11_000,
      starting: 10_000,
      monthly: 0,
      annualRatePct: ONE_PERCENT_A_MONTH_AER,
    };
    expect(monthsToTarget({ ...input, maxMonths: 10 })).toEqual({ status: "months", months: 10 });
    expect(monthsToTarget({ ...input, maxMonths: 9 })).toEqual({
      status: "not-within",
      maxMonths: 9,
    });
  });

  it("a target already met is reached, with or without a rate", () => {
    expect(
      monthsToTarget({ target: 10_000, starting: 10_000, monthly: 0, annualRatePct: 4 }),
    ).toEqual({ status: "reached" });
    expect(
      monthsToTarget({ target: 10_000, starting: 12_000, monthly: 200, annualRatePct: 4 }),
    ).toEqual({ status: "reached" });
  });

  it("a target never reached within the cap says so", () => {
    // £1 a month for 600 months pays in £600; even if every pound grew at 4% for the whole 50
    // years it would be under 600 x 1.04^50 = 600 x 7.107 = £4,264, far short of £1,000,000.
    expect(DEPOSIT_SEARCH_MONTHS).toBe(600);
    expect(
      monthsToTarget({ target: 1_000_000, starting: 0, monthly: 1, annualRatePct: 4 }),
    ).toEqual({ status: "not-within", maxMonths: 600 });
    // With no rate: 500,000 / 25 = 20,000 months, past the 600-month cap.
    expect(monthsToTarget({ target: 500_000, starting: 0, monthly: 25 })).toEqual({
      status: "not-within",
      maxMonths: 600,
    });
    // On the cap's edge: 60,000 / 100 = 600 months is within it; 60,001 needs 601.
    expect(monthsToTarget({ target: 60_000, starting: 0, monthly: 100 })).toEqual({
      status: "months",
      months: 600,
    });
    expect(monthsToTarget({ target: 60_001, starting: 0, monthly: 100 })).toEqual({
      status: "not-within",
      maxMonths: 600,
    });
    // A shorter cap passed in: 1,200 / 100 = 12 months, past a 11-month cap.
    expect(monthsToTarget({ target: 1200, starting: 0, monthly: 100, maxMonths: 11 })).toEqual({
      status: "not-within",
      maxMonths: 11,
    });
  });
});
