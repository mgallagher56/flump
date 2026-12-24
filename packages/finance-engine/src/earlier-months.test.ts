// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { buildCheckInRows, buildSnapshotPayload } from "./check-in.js";
import {
  earlierMonthChoices,
  latestUnrecordedMonth,
  monthAfterSave,
  pickEarlierMonth,
  recordedMonthSet,
  userRecordedMonths,
} from "./earlier-months.js";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";

const A = "A0000000-0000-4000-8000-00000000000A";
const B = "b0000000-0000-4000-8000-00000000000b";

describe("recordedMonthSet", () => {
  it("lists the months with a value for the given accounts, matching ids in any case", () => {
    const set = recordedMonthSet(
      [
        { accountId: A.toLowerCase(), year: 2026, month: 9, value: 10 },
        { account_id: A, year: 2026, month: 3, value: 0 },
        { accountId: B, year: 2026, month: 8, value: 5 },
        { accountId: A, year: 2026, month: 7, value: null },
        { accountId: A, year: 2026, month: 13, value: 5 },
      ],
      [A],
    );
    expect([...set].sort()).toEqual(["2026-03", "2026-09"]);
  });
});

describe("userRecordedMonths", () => {
  it("leaves out a connected account's months from the first its bank recorded, and keeps the ones before", () => {
    const set = userRecordedMonths(
      [{ id: A }, { id: B, connectionId: "c1" }, { id: null }],
      [
        { accountId: A, year: 2026, month: 9, value: 10 },
        { accountId: B, year: 2026, month: 5, value: 4, source: "manual" },
        { accountId: B, year: 2026, month: 7, value: 5, source: "connected" },
        { accountId: B, year: 2026, month: 8, value: 5, source: "connected" },
      ],
      "2026-11",
    );
    expect([...set].sort()).toEqual(["2026-05", "2026-09"]);
  });
});

describe("latestUnrecordedMonth", () => {
  it("is the starting month when it has nothing recorded", () => {
    expect(latestUnrecordedMonth(new Set(["2026-09"]), "2026-10")).toBe("2026-10");
  });
  it("steps back over recorded months, across a year", () => {
    const recorded = new Set(["2026-02", "2026-01", "2025-12"]);
    expect(latestUnrecordedMonth(recorded, "2026-02")).toBe("2025-11");
  });
  it("stops at January 2000: at it, and the starting month when every month is recorded", () => {
    expect(latestUnrecordedMonth(new Set(["2000-02"]), "2000-02")).toBe("2000-01");
    expect(latestUnrecordedMonth(new Set(["2000-02", "2000-01"]), "2000-02")).toBe("2000-02");
  });
});

describe("the months on offer", () => {
  it("this year stops at last month; an earlier year has all twelve", () => {
    const now = earlierMonthChoices("2026-10", "2026-11");
    expect(now.months).toEqual(["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"]);
    expect(now.years[0]).toBe("2026");
    expect(now.years.at(-1)).toBe("2000");
    expect(now.years).toHaveLength(27);
    const before = earlierMonthChoices("2025-03", "2026-11").months;
    expect([before.length, before.at(-1)]).toEqual([12, "12"]);
  });

  it("in January this year has no earlier month, so the years start at last year", () => {
    const { years, months } = earlierMonthChoices("2026-12", "2027-01");
    expect(years[0]).toBe("2026");
    expect(months).toHaveLength(12);
  });

  it("a pick at or after this month becomes last month; last month and before stay", () => {
    expect(pickEarlierMonth("2026-12", "2026-11")).toBe("2026-10");
    expect(pickEarlierMonth("2026-11", "2026-11")).toBe("2026-10");
    expect(pickEarlierMonth("2026-10", "2026-11")).toBe("2026-10");
    expect(pickEarlierMonth("2025-12", "2026-01")).toBe("2025-12");
    expect(pickEarlierMonth("2024-03", "2026-11")).toBe("2024-03");
  });

  it("after a save goes back a month, or on once a later month than the last is saved, and stays at the ends", () => {
    const back = monthAfterSave("2026-01", null, "2026-11");
    expect(back).toEqual({ month: "2025-12", forward: false });
    const last = { month: "2025-06", forward: false };
    expect(monthAfterSave("2025-12", last, "2026-11")).toEqual({ month: "2026-01", forward: true });
    const onward = { month: "2025-12", forward: true };
    expect(monthAfterSave("2025-12", onward, "2026-11")).toEqual({
      month: "2026-01",
      forward: true,
    });
    expect(monthAfterSave("2026-10", onward, "2026-11")).toEqual({
      month: "2026-10",
      forward: true,
    });
    expect(monthAfterSave("2000-01", null, "2026-11")).toEqual({
      month: "2000-01",
      forward: false,
    });
  });
});

describe("what an earlier month asks for and sends", () => {
  it("a joint account and a joint mortgage go whole, not at the person's share", () => {
    const rows = buildCheckInRows(
      [
        { id: A, name: "Joint savings", type: "Saving", ownership: "joint", sharePercent: 50 },
        { id: B, name: "Mortgage", type: "Mortgage", ownership: "joint", sharePercent: 50 },
      ],
      [
        { accountId: A, year: 2026, month: 8, value: 9000 },
        { accountId: B, year: 2026, month: 8, value: -200_000 },
      ],
      "2026-09",
      "2026-11",
      DEFAULT_NET_WORTH_BASIS,
    );
    // August's whole figures: 9,000 (not 4,500), and 200,000 owed shown without its minus.
    expect(rows.map((r) => r.earlierValue)).toEqual([9000, 200_000]);
    expect(rows.map((r) => r.prefill)).toEqual([null, null]);
    const { payload } = buildSnapshotPayload(
      rows,
      { [A.toLowerCase()]: 8000.5, [B]: 201_000 },
      { isCurrentMonth: false },
    );
    expect(payload).toEqual({
      values: [
        { accountId: A.toLowerCase(), value: 8000.5 },
        { accountId: B, value: 201_000 },
      ],
    });
  });
});
