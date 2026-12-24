import type { AccountLine } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { accountLineWords, overdrawnNote } from "./accountLines.js";

const point = (month: string, value: number, x: number, y: number) => ({ month, value, x, y });

const NOW = point("2026-12", 12_480, 0.5, 0.4);

const LINE: AccountLine = {
  recorded: [
    point("2025-12", 9900.4, 0, 0),
    point("2026-06", 11_000, 0.25, 0.2),
    point("2026-11", 11_000, 0.46, 0.2),
    NOW,
  ],
  estimate: [
    NOW,
    point("2027-01", 12_770, 0.54, 0.45),
    point("2027-06", 14_200, 0.75, 0.7),
    point("2027-12", 16_047.6, 1, 1),
  ],
  carried: [false, false, true, false],
  checkedIn: true,
  monthly: 250,
  accounts: 2,
  accountsFlat: 0,
  interestOnly: 0,
  growth: true,
  fromZero: false,
};
const debtOf = (now: number): AccountLine => ({
  ...LINE,
  recorded: [point("2025-12", 5000, 0, 1), point("2026-12", now, 0.5, 0.5)],
  fromZero: true,
});

const places = (line: AccountLine) =>
  accountLineWords("savings", line).amounts.map(({ text, side, anchor }) => [text, side, anchor]);

const upsideDown = (points: AccountLine["recorded"]) => points.map((p) => ({ ...p, y: 1 - p.y }));

const nowAt = (x: number) => {
  const now = { ...NOW, x };
  const words = accountLineWords("savings", { ...LINE, recorded: [LINE.recorded[0]!, now] });
  return [
    words.months.find((m) => m.text === "Now")?.wideOnly,
    words.amounts.find((a) => a.now)?.wideOnly,
  ];
};

const titleFrom = (month: string) =>
  accountLineWords("savings", { ...LINE, recorded: [point(month, 9900, 0, 0), NOW] }).title;

describe("the words for a page's line", () => {
  it("says the change, the estimate and what it rests on", () => {
    const words = accountLineWords("savings", LINE);
    // 12,480 less 9,900.
    expect(words.title).toBe("Up £2,580 over the past year");
    expect(words.estimate).toBe(
      "Estimate: £16,048 a year from now, if you keep saving the same each month at the interest rates you saved.",
    );
    expect(words.summary).toBe("From £9,900 in December 2025 to £12,480 now.");
    expect(words.notes).toEqual(["The scale does not start at zero."]);
  });

  it("leaves the year out of a month less than a year ago", () => {
    expect(titleFrom("2026-01")).toBe("Up £2,580 since January");
    expect(titleFrom("2025-12")).toBe("Up £2,580 over the past year");
    expect(titleFrom("2025-11")).toBe("Up £2,580 since November 2025");
  });

  it("says nothing of the scale where every month is £0", () => {
    const flat = [point("2026-11", 0, 0, 0), point("2026-12", 0, 1, 0)];
    expect(accountLineWords("savings", { ...LINE, recorded: flat, estimate: null }).notes).toEqual(
      [],
    );
  });

  it("names a month once where there are only two", () => {
    const two = [point("2026-11", 100, 0, 0), point("2026-12", 200, 1, 1)];
    const { months } = accountLineWords("savings", { ...LINE, recorded: two, estimate: null });
    expect(months.map(({ text }) => text)).toEqual(["Nov 2026", "Now"]);
  });

  it("says when overdrawn accounts are left out", () => {
    expect(overdrawnNote(0)).toBeNull();
    expect(overdrawnNote(1)).toBe("Your overdrawn current account is not in this line.");
    expect(overdrawnNote(2)).toBe("Your overdrawn current accounts are not in this line.");
  });

  it("says a fall and no change with no judgement", () => {
    expect(accountLineWords("debt", debtOf(1779)).title).toBe("Down £3,221 over the past year");
    expect(accountLineWords("debt", debtOf(5000.4)).title).toBe("No change over the past year");
  });

  it.each([
    ["debt", {}, "£16,048 left a year from now, if you keep making the minimum payments."],
    [
      "mortgage",
      { accounts: 1 },
      "£16,048 a year from now, if you keep paying the same each month at the interest rate you saved.",
    ],
    [
      "mortgage",
      {},
      "£16,048 a year from now, if you keep paying the same each month at the interest rates you saved.",
    ],
    [
      "savings",
      { growth: false },
      "£16,048 a year from now, if you keep saving the same each month, with no interest or growth added.",
    ],
    [
      "savings",
      { monthly: 0 },
      "£16,048 a year from now, at the interest rates you saved, with nothing more paid in.",
    ],
    [
      "pension",
      {},
      "£16,048 a year from now, if the same keeps being paid in each month, at the growth rates you saved.",
    ],
    [
      "pension",
      { growth: false },
      "£16,048 a year from now, if the same keeps being paid in each month, with no growth added.",
    ],
    [
      "pension",
      { monthly: 0 },
      "£16,048 a year from now, at the growth rates you saved, with nothing more paid in.",
    ],
  ] as const)("%s %o", (key, extra, sentence) => {
    expect(accountLineWords(key, { ...LINE, ...extra }).estimate).toBe(`Estimate: ${sentence}`);
  });

  it("says what the estimate leaves at today's balance", () => {
    expect(
      accountLineWords("mortgage", { ...LINE, interestOnly: 1, accountsFlat: 1, fromZero: true })
        .notes,
    ).toEqual([
      "Your interest-only mortgage stays at today's balance.",
      "1 account stays at today's balance, as it has no saved rate or payment to use.",
    ]);
  });

  it("puts each amount on the side the line leaves free", () => {
    // Climbing all the way: under the start, up and left of now, over the end.
    expect(places(LINE)).toEqual([
      ["£9,900", "below", "start"],
      ["£12,480", "above", "end"],
      ["£16,048", "above", "end"],
    ]);
    expect(
      places({
        ...LINE,
        recorded: upsideDown(LINE.recorded),
        estimate: upsideDown(LINE.estimate ?? []),
      }),
    ).toEqual([
      ["£9,900", "above", "start"],
      ["£12,480", "above", "start"],
      ["£16,048", "below", "end"],
    ]);
    // A fall, then a climb: under the low turn.
    expect(places({ ...LINE, recorded: [point("2026-11", 13_000, 0, 1), NOW] })[1]).toEqual([
      "£12,480",
      "below",
      "middle",
    ]);
  });

  it("names five months on a wide chart and three on a phone", () => {
    expect(accountLineWords("savings", LINE).months).toEqual([
      { text: "Dec 2025", x: 0, wideOnly: false },
      { text: "Nov 2026", x: 0.46, wideOnly: true },
      { text: "Now", x: 0.5, wideOnly: false, now: true },
      { text: "Jun 2027", x: 0.75, wideOnly: true },
      { text: "Dec 2027", x: 1, wideOnly: false },
    ]);
  });

  it("leaves out now's month and amount where a neighbour is too close", () => {
    expect(nowAt(0.4)).toEqual([false, false]);
    // 0.2 from the start: under 0.27 and 0.36, so on a wide chart only.
    expect(nowAt(0.2)).toEqual([true, true]);
    expect(nowAt(0.9)).toEqual([undefined, undefined]);
  });

  it("draws an estimate alone, from now", () => {
    const words = accountLineWords("pension", {
      ...LINE,
      recorded: [{ ...NOW, x: 0 }],
      carried: [false],
    });
    expect(words.title).toBe("The next 12 months");
    expect(words.summary).toBe("£12,480 now.");
    expect(words.months[0]).toEqual({ text: "Now", x: 0, wideOnly: false, now: true });
    expect(words.amounts[0]).toMatchObject({ text: "£12,480", side: "below", anchor: "start" });
  });

  it("draws history alone, with nothing said about an estimate", () => {
    const words = accountLineWords("mortgage", {
      ...LINE,
      recorded: [LINE.recorded[0]!, { ...NOW, x: 1 }],
      estimate: null,
      interestOnly: 1,
    });
    expect(words.estimate).toBeNull();
    expect(words.notes).toEqual(["The scale does not start at zero."]);
    expect(words.amounts.at(-1)).toMatchObject({ text: "£12,480", anchor: "end", now: true });
    expect(words.months.at(-1)).toEqual({ text: "Now", x: 1, wideOnly: false, now: true });
  });

  it("lists every month once, with where it came from", () => {
    const line = { ...LINE, carried: [false, false, true, true] };
    expect(accountLineWords("savings", line).rows.map((r) => [r.month, r.amount, r.kind])).toEqual([
      ["Dec 2025", "£9,900", "Recorded"],
      ["Jun 2026", "£11,000", "Recorded"],
      ["Nov 2026", "£11,000", "Carried from the last check-in"],
      ["Dec 2026", "£12,480", "Your saved balance today"],
      ["Jan 2027", "£12,770", "Estimate"],
      ["Jun 2027", "£14,200", "Estimate"],
      ["Dec 2027", "£16,048", "Estimate"],
    ]);
  });
});
