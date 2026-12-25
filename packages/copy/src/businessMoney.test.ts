import { describe, expect, it } from "vite-plus/test";
import {
  BUSINESS_DATE_STARTERS,
  businessDateLine,
  businessMoneyInLine,
  businessMonthName,
  businessMonthSums,
  businessMonthsLine,
  businessMonthWord,
  businessStartersLeft,
} from "./businessMoney.js";

const TODAY = "2026-12-25";
const same = (value: string) => value;
const money = (amount: number) => `£${amount.toFixed(2)}`;
const date = {
  id: "a",
  name: "VAT Return",
  dueOn: "2027-02-07",
  repeats: "quarterly",
  doneOn: null,
} as const;

describe("the words for dates and money", () => {
  it("says when a date is due, that it has passed, and when it was done", () => {
    expect(businessDateLine(date, TODAY, same)).toBe("Due 2027-02-07, every 3 months");
    expect(businessDateLine({ ...date, dueOn: TODAY }, TODAY, same)).toMatch(/^Due /);
    expect(
      businessDateLine({ ...date, dueOn: "2026-12-24", doneOn: "2026-09-24" }, TODAY, same),
    ).toBe("Was due 2026-12-24, every 3 months. Last done 2026-09-24");
    const once = { ...date, repeats: "never" } as const;
    expect(businessDateLine(once, TODAY, same)).toBe("Due 2027-02-07");
    expect(businessDateLine({ ...once, dueOn: "2026-12-24" }, TODAY, same)).toBe(
      "Was due 2026-12-24",
    );
    expect(businessDateLine({ ...once, doneOn: "2026-12-20" }, TODAY, same)).toBe(
      "Done 2026-12-20",
    );
  });

  it("leaves out the common dates that are already kept, whatever their case", () => {
    const left = businessStartersLeft([{ name: " vat return " }]);
    expect(left).toHaveLength(BUSINESS_DATE_STARTERS.length - 1);
    expect(left.map((s) => s.name)).not.toContain("VAT Return");
  });

  it("links to pages on GOV.UK only", () => {
    for (const { link } of BUSINESS_DATE_STARTERS) {
      expect(link?.url ?? "https://www.gov.uk/").toMatch(/^https:\/\/www\.gov\.uk\//);
    }
  });

  it("says what kind of money came in, unless it is something else", () => {
    expect(businessMoneyInLine({ receivedOn: TODAY, kind: "owner" }, same)).toBe(
      `${TODAY}, put in by an owner or director`,
    );
    expect(businessMoneyInLine({ receivedOn: TODAY, kind: "other" }, same)).toBe(TODAY);
  });

  it("sums up a month", () => {
    expect(businessMonthName("2026-12")).toBe("December 2026");
    const month = { earned: 30.3, paid: 112.6, putIn: 0 };
    expect(businessMonthSums(month, money)).toBe("£30.30 in and £112.60 out");
    expect(businessMonthSums({ ...month, putIn: 5 }, money)).toContain(
      "with £5.00 put in by its owners or directors",
    );
    expect(businessMonthWord(month)).toBe("more out than in");
    expect(businessMonthWord({ ...month, earned: 200 })).toBe("more in than out");
    expect(businessMonthWord({ ...month, earned: 112.6 })).toBe("the same in and out");
  });

  it("counts months, one and many", () => {
    expect([1, 0, 7.5].map(businessMonthsLine)).toEqual(["1 month", "0 months", "7.5 months"]);
  });
});
