import { selectClearViewFromRows } from "@flump/finance-engine/clear-view";
import type { ClearView, ClearViewRow } from "@flump/finance-engine/clear-view";
import { describe, expect, it } from "vite-plus/test";
import {
  amountText,
  CLEAR_VIEW,
  figuresOn,
  hasNothingSaved,
  isRounded,
  mainFigures,
  otherTotals,
  rowName,
  shareLine,
  VIEW_CHOICE,
} from "./clearView.js";

const EMPTY = selectClearViewFromRows({ today: new Date("2026-12-25T12:00:00Z") });
const view = (more: Partial<ClearView> = {}): ClearView => ({ ...EMPTY, ...more });
const row = (more: Partial<ClearViewRow> = {}): ClearViewRow => ({
  id: "a",
  name: "Current account",
  amount: 100,
  sharePercent: null,
  belowZero: false,
  ...more,
});

const month = (value: ClearView["month"]) => mainFigures(view({ month: value }))[1];

describe("Clear view's words", () => {
  it("never puts Clear view on a button alone", () => {
    expect(CLEAR_VIEW.toFullView).toBe("Switch to Full view");
    expect(VIEW_CHOICE.open).not.toContain("Clear");
  });

  it("does not say whether the month is short, or name the tax notes, while amounts are hidden", () => {
    const short = view({ month: { kind: "short", figure: 40, leavesOut: null } });
    const over = view({ month: { kind: "leftOver", figure: 40, leavesOut: null } });
    expect(mainFigures(short)[1]?.label).toBe("Short each month");
    expect(mainFigures(short, true)[1]?.label).toBe("Balance each month");
    expect(mainFigures(over, true)[1]?.label).toBe("Balance each month");
    const estimatedTax = {
      amount: 500,
      notes: ["Counts pay of £60,000."],
      notice: null,
      missing: [],
    };
    const taxed = view({ others: { savings: null, pensions: null, estimatedTax } });
    expect(otherTotals(taxed)[0]?.hint).toContain("£60,000");
    expect(otherTotals(taxed, true)[0]?.hint).not.toContain("£60,000");
  });

  it("dates the figures and names a line", () => {
    expect(figuresOn("25 December 2026")).toBe("Your figures on 25 December 2026");
    expect(rowName(row())).toBe("Current account");
    expect(rowName(row({ belowZero: true }))).toBe("Current account (below zero)");
    expect(shareLine(row())).toBeNull();
    expect(shareLine(row({ sharePercent: 40 }))).toBe("Your 40% share");
    expect(amountText(1200)).toBe("£1,200");
    expect(amountText(null)).toBe("Not set");
  });

  it("says Not set for each unknown figure, never £0", () => {
    expect(mainFigures(view()).map((f) => [f.key, f.label, f.value, f.isAmount])).toEqual([
      ["netWorth", "Net worth", "Not set", false],
      ["month", "Left over each month", "Not set", false],
      ["breathingRoom", "Breathing room", "Not set", false],
    ]);
  });

  it("shows the three known figures", () => {
    const figures = mainFigures(
      view({
        netWorth: 44_000,
        month: { kind: "leftOver", figure: 307, leavesOut: null },
        breathingRoomMonths: 5.7,
      }),
    );
    // 5.7 months reads to the nearest half month.
    expect(figures.map((f) => f.value)).toEqual(["£44,000", "£307", "About 5.5 months"]);
    expect(figures[1]?.hint).toBe("Money in minus money out.");
  });

  it("names a shortfall, and says why a month is not known", () => {
    expect(month({ kind: "short", figure: 80, leavesOut: "Leaves out Plan 5." })).toMatchObject({
      label: "Short each month",
      value: "£80",
      hint: "Leaves out Plan 5.",
    });
    expect(month({ kind: "incomeOnly", figure: 2000, leavesOut: null })).toMatchObject({
      value: "Not set",
      hint: CLEAR_VIEW.spendingMissing,
    });
    expect(month({ kind: "refused", notice: "No rates yet." })?.hint).toBe("No rates yet.");
  });

  it("says when a mortgaged property has no value", () => {
    expect(mainFigures(view({ homeValueMissing: true }))[0]?.hint).toBe(
      CLEAR_VIEW.homeValueMissing,
    );
  });

  it("lists only the other totals the person has", () => {
    expect(otherTotals(view())).toEqual([]);
    expect(
      otherTotals(
        view({
          others: {
            savings: 9000,
            pensions: null,
            estimatedTax: { amount: 640, notes: ["One."], notice: null, missing: [] },
          },
        }),
      ),
    ).toEqual([
      {
        key: "savings",
        label: "Savings and investments",
        amount: 9000,
        hint: "Already listed in what you own.",
      },
      {
        key: "estimatedTax",
        label: "Estimated tax bill",
        amount: 640,
        hint: "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them. Tax on income not taxed through PAYE. One.",
      },
    ]);
  });

  it("says why a tax estimate is not known, and never leaves it out", () => {
    const estimatedTax = { amount: null, notes: [], notice: null, missing: ["annualSalary"] };
    const [total] = otherTotals(view({ others: { savings: null, pensions: null, estimatedTax } }));
    expect(total?.amount).toBeNull();
    expect(total?.hint).toMatch(/^Add your salary to see an estimated tax bill/);
  });

  it("knows when pence are rounded away, and when nothing is saved", () => {
    const own = { rows: [row({ amount: 10.5 })], notCounted: [], total: 10.5 };
    expect(isRounded(view({ own }))).toBe(true);
    expect(isRounded(view({ own: { ...own, rows: [row()] } }))).toBe(false);
    expect(hasNothingSaved(view())).toBe(true);
    expect(hasNothingSaved(view({ own }))).toBe(false);
    // Tax records alone still have an estimate to show.
    const estimatedTax = { amount: 800, notes: [], notice: null, missing: [] };
    const others = { savings: null, pensions: null, estimatedTax };
    expect(hasNothingSaved(view({ others }))).toBe(false);
    expect(hasNothingSaved(view({ own: { rows: [], notCounted: [row()], total: 0 } }))).toBe(false);
  });
});
