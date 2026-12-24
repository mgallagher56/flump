import { describe, expect, it } from "vite-plus/test";
import { ratePeriodsFromDrafts } from "./mortgage-rate-periods.js";

const draft = (ratePct: number | null, startDate: string, endDate: string) => ({
  ratePct,
  startDate,
  endDate,
});

describe("ratePeriodsFromDrafts", () => {
  it("drops wholly blank rows and sorts the rest earliest first", () => {
    expect(
      ratePeriodsFromDrafts([
        draft(4, "2027-01-01", "2027-12-31"),
        draft(null, "", ""),
        draft(3, "2026-01-01", "2026-12-31"),
      ]),
    ).toEqual({
      periods: [
        { startDate: "2026-01-01", endDate: "2026-12-31", ratePct: 3 },
        { startDate: "2027-01-01", endDate: "2027-12-31", ratePct: 4 },
      ],
    });
    expect(ratePeriodsFromDrafts([draft(null, "", "")])).toEqual({ periods: [] });
  });

  it("refuses a half-filled row and each broken rule", () => {
    const problemOf = (...drafts: Array<ReturnType<typeof draft>>) => ratePeriodsFromDrafts(drafts);
    expect(problemOf(draft(3, "2026-01-01", ""))).toEqual({ problem: "incomplete" });
    expect(problemOf(draft(null, "2026-01-01", "2026-02-01"))).toEqual({ problem: "incomplete" });
    expect(problemOf(draft(3, "2026-02-30", "2026-03-01"))).toEqual({ problem: "date" });
    expect(problemOf(draft(3, "2026-02-02", "2026-02-01"))).toEqual({ problem: "order" });
    expect(problemOf(draft(101, "2026-01-01", "2026-02-01"))).toEqual({ problem: "rate" });
    expect(
      problemOf(draft(3, "2026-01-01", "2026-02-01"), draft(4, "2026-02-01", "2026-03-01")),
    ).toEqual({ problem: "overlap" });
  });
});
