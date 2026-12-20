// @vitest-environment node

import { fileURLToPath } from "node:url";
import { selectDebtsOverTime, selectHoldingsOverTime } from "@flump/finance-engine";
import type {
  DebtsOverTime,
  HeldGroup,
  HoldingsOverTime,
  NetWorthPoint,
  OwedGroup,
} from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { HISTORY_COPY } from "./components/SnapshotHistoryPage/SnapshotHistoryPage";
import {
  DEBTS_COPY,
  debtsSummary,
  debtsTotalLabel,
  formatShare,
  HELD_GROUP_LABELS,
  HOLDINGS_COPY,
  holdingsSummary,
  holdingsTotalLabel,
  monthSource,
  OWED_GROUP_LABELS,
} from "./holdingsModel";

/**
 * The mobile net worth history's over-time sections and spreadsheet link say what web's say (E30
 * v2 on the phone). The app keeps those words in `apps/mobile/src/copy/historyOverTime.ts`; this
 * test, run by web's suite so a web-only change fails at once, pins them to web's own. The mobile
 * file sits outside this project, so it is loaded by path (as `accountsCopyParity`).
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

interface MobileOverTime {
  OVER_TIME: Record<string, string>;
  HOLDINGS: Record<string, string>;
  DEBTS: Record<string, string>;
  HELD_GROUP_LABELS: Record<HeldGroup, string>;
  OWED_GROUP_LABELS: Record<OwedGroup, string>;
  monthSource(m: { carried: boolean }): string;
  formatShare(share: number | null): string;
  holdingsSummary(holdings: HoldingsOverTime, currentMonth: string): string;
  debtsSummary(debts: DebtsOverTime, currentMonth: string): string;
  holdingsTotalLabel(month: string): string;
  debtsTotalLabel(month: string): string;
  chartKeyLabel(total: string): string;
}

async function mobile(): Promise<MobileOverTime> {
  const words: MobileOverTime = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/historyOverTime.ts", MOBILE_SRC))
  );
  return words;
}

/** Web's summaries format whole pounds, as `useFormatCurrency` with no pence. */
const whole = (v: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(v);

const ACCOUNTS = [
  { id: "cash", type: "Current" },
  { id: "isa", type: "Saving" },
  { id: "pension", type: "Pension" },
  { id: "card", type: "Credit Card" },
  { id: "mortgage", type: "Mortgage" },
];

/** `carried` true: no row this month; a list: only those accounts carried (the month partly so). */
function point(
  month: string,
  values: Record<string, number>,
  carried: boolean | ReadonlyArray<string> = false,
): NetWorthPoint {
  const accounts = Object.entries(values).map(([accountId, value]) => ({
    accountId,
    value,
    isLiability: accountId === "card" || accountId === "mortgage",
    carried: carried === true || (Array.isArray(carried) && carried.includes(accountId)),
  }));
  const owned = accounts.filter((a) => !a.isLiability).reduce((s, a) => s + a.value, 0);
  const owed = accounts.filter((a) => a.isLiability).reduce((s, a) => s + a.value, 0);
  return {
    month,
    netWorth: owned - owed,
    totalAssets: owned,
    totalLiabilities: owed,
    accounts,
    addedAccountIds: [],
    allCarried: carried === true,
  };
}

/** November recorded for all but the ISA and the card: a month partly carried. */
const PARTLY = [
  point("2026-10", { cash: 1000, isa: 3000, pension: 9000, card: 900, mortgage: 150_000 }),
  point("2026-11", { cash: 1200, isa: 3000, pension: 9300, card: 900, mortgage: 149_500 }, [
    "isa",
    "card",
  ]),
];

const SERIES = [
  point("2026-09", { cash: 1000, isa: 3000, pension: 9000, card: 900, mortgage: 150_000 }),
  point("2026-10", { cash: 1000, isa: 3000, pension: 9000, card: 900, mortgage: 150_000 }, true),
  point("2026-11", { cash: 1200, isa: 3100, pension: 9300, card: 600, mortgage: 149_500 }, true),
];

describe("the mobile net worth history's over-time sections say what web's say", () => {
  it("the fixed words and group names", async () => {
    const m = await mobile();
    expect(m.OVER_TIME.show).toBe(HISTORY_COPY.showOverTime);
    expect(m.OVER_TIME.downloadSpreadsheet).toBe(HISTORY_COPY.downloadSpreadsheet);
    for (const key of ["title", "description", "chartTitle", "tableCaption", "rest"] as const) {
      expect([key, m.HOLDINGS[key]]).toEqual([key, HOLDINGS_COPY[key]]);
    }
    for (const key of ["title", "description", "chartTitle", "tableCaption"] as const) {
      expect([key, m.DEBTS[key]]).toEqual([key, DEBTS_COPY[key]]);
    }
    expect(m.HELD_GROUP_LABELS).toEqual(HELD_GROUP_LABELS);
    expect(m.OWED_GROUP_LABELS).toEqual(OWED_GROUP_LABELS);
    // Web's table total labels and legend names.
    expect(m.HOLDINGS.total).toBe("What you own");
    expect(m.DEBTS.total).toBe("What you owe");
    expect(m.chartKeyLabel(m.HOLDINGS.total)).toBe("What you own: chart key");
    expect(m.chartKeyLabel(m.DEBTS.total)).toBe("What you owe: chart key");
  });

  it("the summaries, carried months, shares and total labels", async () => {
    const m = await mobile();
    const holdings = selectHoldingsOverTime(SERIES, ACCOUNTS);
    const debts = selectDebtsOverTime(SERIES, ACCOUNTS);
    for (const current of ["2026-11", "2026-12"]) {
      expect(m.holdingsSummary(holdings, current)).toBe(holdingsSummary(holdings, current));
      expect(m.debtsSummary(debts, current)).toBe(debtsSummary(debts, current, whole));
    }
    // A month partly carried: "This month's bar includes saved balances, not yet recorded."
    const partHeld = selectHoldingsOverTime(PARTLY, ACCOUNTS);
    const partOwed = selectDebtsOverTime(PARTLY, ACCOUNTS);
    expect(m.holdingsSummary(partHeld, "2026-11")).toBe(holdingsSummary(partHeld, "2026-11"));
    expect(m.holdingsSummary(partHeld, "2026-11")).toContain("includes saved balances");
    expect(m.debtsSummary(partOwed, "2026-11")).toBe(debtsSummary(partOwed, "2026-11", whole));
    for (const share of [0.6, 0.004, null]) {
      expect(m.formatShare(share)).toBe(formatShare(share));
    }
    for (const carried of [true, false]) {
      expect(m.monthSource({ carried })).toBe(monthSource({ carried }));
    }
    expect(m.holdingsTotalLabel("2026-11")).toBe(holdingsTotalLabel("2026-11"));
    expect(m.debtsTotalLabel("2026-11")).toBe(debtsTotalLabel("2026-11"));
  });
});
