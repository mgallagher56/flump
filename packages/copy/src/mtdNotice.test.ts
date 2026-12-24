import { checkMtdQualifyingIncome } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { mtdNoticeCopy } from "./mtdNotice.js";

/** The notice over the threshold, for one annual self-employed record. */
const overNotice = (amount: number, date: string, taxYear: string) => {
  const check = checkMtdQualifyingIncome(
    [
      {
        id: "r1",
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Income",
        amount,
        frequency: "annual",
        date,
        endDate: null,
        notes: null,
        accountId: null,
      },
    ],
    taxYear,
    "2026-11-25",
  );
  if (!check) {
    throw new Error("fixture: measured year");
  }
  return mtdNoticeCopy({ kind: "over", check });
};

describe("the Making Tax Digital notice", () => {
  it("says nothing when there is nothing to say", () => {
    expect(mtdNoticeCopy({ kind: "none" })).toBeNull();
  });

  it("gives the general line with one link when the position is unknown", () => {
    const notice = mtdNoticeCopy({ kind: "unknown" });
    expect(notice?.lead).toEqual([
      "Making Tax Digital for Income Tax asks some self-employed people and landlords to keep digital records and send quarterly updates through software.",
      "Flump does not send anything to HMRC.",
    ]);
    expect(notice?.details).toEqual([]);
    expect(notice?.links.map((l) => l.label)).toEqual(["Check if you need to use it on GOV.UK"]);
  });

  it("names the year, the threshold and the start date when over it", () => {
    const notice = overNotice(52_000, "2024-06-01", "2024/25");
    expect(notice?.lead).toEqual([
      "The self-employed and property income you recorded for the 2024 to 2025 tax year, before expenses, is over £50,000.",
      "Making Tax Digital for Income Tax may apply to you from 6 April 2026.",
    ]);
    expect(notice?.details).toEqual([
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      "From 6 April 2026, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.",
      "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ]);
    expect(notice?.links.map((l) => l.label)).toEqual([
      "Check if you need to use it on GOV.UK",
      "Sign up on GOV.UK",
    ]);
  });

  it("states £30,000 and 6 April 2027 for the 2025 to 2026 tax year", () => {
    const notice = overNotice(31_000, "2025-06-01", "2025/26");
    expect(notice?.kind).toBe("over");
    expect(notice?.lead).toEqual([
      "The self-employed and property income you recorded for the 2025 to 2026 tax year, before expenses, is over £30,000.",
      "Making Tax Digital for Income Tax may apply to you from 6 April 2027.",
    ]);
    expect(notice?.details).toEqual([
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      "From 6 April 2027, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.",
      "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ]);
    expect(notice?.links.map((l) => l.label)).toEqual([
      "Check if you need to use it on GOV.UK",
      "Sign up on GOV.UK",
    ]);
  });

  it("states £20,000 and 6 April 2028 for the 2026 to 2027 tax year", () => {
    const notice = overNotice(21_000, "2026-06-01", "2026/27");
    expect(notice?.kind).toBe("over");
    expect(notice?.lead).toEqual([
      "The self-employed and property income you recorded for the 2026 to 2027 tax year, before expenses, is over £20,000.",
      "Making Tax Digital for Income Tax may apply to you from 6 April 2028.",
    ]);
    expect(notice?.details).toEqual([
      "Making Tax Digital for Income Tax is a set of HMRC rules for keeping records and reporting self-employed and property income through software.",
      "From 6 April 2028, HMRC expects people over its threshold to keep digital records and send quarterly updates using compatible software.",
      "HMRC works this out from your Self Assessment tax return, not from Flump. Some people are exempt.",
      "Flump does not send anything to HMRC and is not compatible software for this.",
    ]);
    expect(notice?.links.map((l) => l.label)).toEqual([
      "Check if you need to use it on GOV.UK",
      "Sign up on GOV.UK",
    ]);
  });
});
