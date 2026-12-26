import { describe, expect, it } from "vite-plus/test";
import { addDays, nextRenewal, renewalNeedsReminder } from "./renewal-reminders";

const day = (instant: Date) => instant.toISOString().slice(0, 10);

function remindedDays(start: string, plan: "monthly" | "annual", count: number): Array<string> {
  const anchor = new Date(`${start}T12:00:00Z`);
  const due: Array<string> = [];
  let renewal = nextRenewal(anchor, plan, anchor);
  let lastRemindedOrStarted = start;
  for (let i = 0; i < count; i += 1) {
    const after = nextRenewal(renewal, plan, anchor);
    if (renewalNeedsReminder({ plan, paymentAfter: day(after), lastRemindedOrStarted })) {
      due.push(day(renewal));
      lastRemindedOrStarted = day(renewal);
    }
    renewal = after;
  }
  return due;
}

describe("renewalNeedsReminder (section 258 of the 2024 Act)", () => {
  // Worked by hand. A contract made on 15 January: the first six months run from 16 January to
  // 15 July, and the last payment in them is 15 July. The next six run from 16 July to 15 January.
  it("reminds a monthly plan about the last payment of each six months", () => {
    expect(remindedDays("2027-01-15", "monthly", 18)).toEqual([
      "2027-07-15",
      "2028-01-15",
      "2028-07-15",
    ]);
  });

  // Worked by hand: from 31 August, 1 September to 28 February, then 1 March to 31 August.
  it("keeps to the calendar for a plan billed on the 31st", () => {
    expect(remindedDays("2026-08-31", "monthly", 12)).toEqual(["2027-02-28", "2027-08-31"]);
  });

  it("ends six months on the last day of a month with no such date", () => {
    expect(remindedDays("2026-08-30", "monthly", 6)).toEqual(["2027-02-28"]);
  });

  it("reminds a yearly plan about every payment", () => {
    expect(remindedDays("2028-02-29", "annual", 4)).toEqual([
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("stays due at the next payment when a reminder was missed", () => {
    expect(
      renewalNeedsReminder({
        plan: "monthly",
        paymentAfter: "2027-09-15",
        lastRemindedOrStarted: "2027-01-15",
      }),
    ).toBe(true);
  });
});

describe("nextRenewal", () => {
  it("counts months in UTC, as Stripe does, when the London day differs", () => {
    const boughtOnFirstOfJuneInLondon = new Date("2027-05-31T23:30:00Z");
    expect(
      nextRenewal(new Date("2027-11-30T23:30:00Z"), "monthly", boughtOnFirstOfJuneInLondon),
    ).toEqual(new Date("2027-12-31T23:30:00Z"));
  });
});

describe("addDays", () => {
  it("counts calendar days over a clock change and a year end", () => {
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });
});
