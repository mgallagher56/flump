import { selectPayHistory } from "@flump/finance-engine/pay";
import type { SavedPayChange } from "@flump/finance-engine/pay";
import { describe, expect, test } from "vite-plus/test";
import {
  editPayLabel,
  payAmount,
  payLineAmounts,
  payHistoryWords,
  payLineSummary,
  payLineYears,
  payRowLabel,
  removePayMessage,
} from "./payHistory.js";

const change = (
  startMonth: string | null,
  amount: number,
  over: Partial<SavedPayChange> = {},
): SavedPayChange => ({
  id: `${startMonth}`,
  startMonth,
  kind: "salary",
  amount,
  current: false,
  createdAt: "2026-12-24T09:00:00.000Z",
  updatedAt: "2026-12-24T09:00:00.000Z",
  ...over,
});
const pageOf = (...entries: Array<SavedPayChange>) => {
  const now = entries.find((entry) => entry.current);
  return selectPayHistory(entries, now ? { kind: now.kind, amount: now.amount } : null, "2026-12");
};

const sides = (first: number, last: number) => {
  const { line } = pageOf(change("2025-04", first), change("2026-04", last, { current: true }));
  return line && payLineAmounts(line).map(({ text, side }) => [text, side]);
};

describe("payHistoryWords", () => {
  test("says the pay now, since when, and what it was before", () => {
    const page = pageOf(change("2025-04", 36_000), change("2026-04", 38_400, { current: true }));
    expect(payHistoryWords(page)).toEqual({
      title: "£38,400 a year since April 2026",
      change: "Up from £36,000.",
      prompt: null,
    });
    const lower = pageOf(change("2025-04", 40_000), change("2026-04", 38_400, { current: true }));
    expect(payHistoryWords(lower).change).toBe("Down from £40,000.");
    // The same pay twice, to the penny or once rounded, is neither up nor down.
    for (const before of [38_400, 38_399.8]) {
      const level = pageOf(change("2025-04", before), change("2026-04", 38_400, { current: true }));
      expect(payHistoryWords(level).change).toBeNull();
    }
  });

  test("compares nothing across kinds of pay", () => {
    const page = pageOf(
      change("2025-04", 15.5, { kind: "hourly" }),
      change("2026-04", 38_400, { current: true }),
    );
    expect(payHistoryWords(page)).toMatchObject({
      change: "Before that, £15.50 an hour.",
      prompt: "Add another change to see a line.",
    });
  });

  test("asks for what a line needs", () => {
    expect(
      payHistoryWords(selectPayHistory([], { kind: "salary", amount: 38_400 }, "2026-12")),
    ).toEqual({
      title: "£38,400 a year",
      change: null,
      prompt:
        "Add earlier pay to see how it has changed. Each change you save from now on is kept here.",
    });
    const undated = pageOf(change(null, 36_000), change("2026-12", 38_400, { current: true }));
    expect(payHistoryWords(undated).prompt).toBe(
      "Add the month your £36,000 a year began to see both on a line.",
    );
    expect(undated.rows.map(payRowLabel)).toEqual(["From Dec 2026", "Before Dec 2026"]);
  });

  test("says when no pay is saved now", () => {
    expect(payHistoryWords(pageOf(change("2025-04", 36_000))).title).toBe("No pay saved now");
  });
});

test("an hourly rate keeps its pence, a salary does not", () => {
  expect(payAmount({ kind: "hourly", amount: 15.5 })).toBe("£15.50");
  expect(payAmount({ kind: "hourly", amount: 15 })).toBe("£15");
  expect(payAmount({ kind: "salary", amount: 38_400.5 })).toBe("£38,401");
});

describe("the line", () => {
  test("is said step by step", () => {
    const { line } = pageOf(
      change("2025-04", 36_000),
      change("2026-04", 38_400, { current: true }),
    );
    expect(line && payLineSummary(line)).toBe(
      "£36,000 a year from April 2025, £38,400 a year from April 2026",
    );
  });

  test("puts each end's amount where its step leaves room", () => {
    expect(sides(36_000, 38_400)).toEqual([
      ["£36,000", "below"],
      ["£38,400", "above"],
    ]);
    expect(sides(38_400, 36_000)).toEqual([
      ["£38,400", "above"],
      ["£36,000", "below"],
    ]);
  });

  test("labels the years that have room, fewer on a phone", () => {
    // April 2022 to December 2026 is 56 months: Januaries at 9, 21, 33 and 45 of 56.
    const { line } = pageOf(
      change("2022-04", 30_000),
      change("2026-04", 38_400, { current: true }),
    );
    expect(line && payLineYears(line).map(({ text, wideOnly }) => [text, wideOnly])).toEqual([
      ["Apr 2022", false],
      ["2023", true],
      ["2024", false],
      ["2025", false],
      ["2026", false],
      ["Now", false],
    ]);
    // April 1990 to December 2026: 36 Januaries, one in three on a wide page.
    const long = pageOf(
      change("1990-04", 10_000),
      change("2026-04", 38_400, { current: true }),
    ).line;
    const labels = long ? payLineYears(long) : [];
    expect(labels.length).toBeLessThanOrEqual(13);
    expect(labels.filter(({ wideOnly }) => !wideOnly).length).toBeLessThanOrEqual(6);
  });
});

test("names one saved pay by its amount and month", () => {
  const [row] = pageOf(change("2024-04", 41_000)).rows;
  if (!row) {
    throw new Error("no row");
  }
  expect(editPayLabel(row)).toBe("Edit £41,000 a year, from Apr 2024");
  expect(removePayMessage(row)).toBe(
    "£41,000 a year, from Apr 2024, will be removed from your pay history.",
  );
});
