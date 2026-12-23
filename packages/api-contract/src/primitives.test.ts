import { describe, expect, it } from "vite-plus/test";
import {
  IsoDate,
  IsoDateTime,
  looksLikeEncryptedName,
  Money,
  MoneyNonNegative,
  PensionPercent,
  Percent,
} from "./primitives.js";

describe("Money", () => {
  it.each([0, 12, 1204.5, -3.25, 0.07, 9_999_999_999.99, 1_234_567_890.12, 8_765_432_109.87])(
    "accepts %s",
    (v) => {
      expect(Money.safeParse(v).success).toBe(true);
    },
  );
  it.each([1.005, 1_234_567_890.125, Number.NaN, Number.POSITIVE_INFINITY, "12", null, 1e10])(
    "rejects %s",
    (v) => {
      expect(Money.safeParse(v).success).toBe(false);
    },
  );
  it("MoneyNonNegative rejects negatives", () => {
    expect(MoneyNonNegative.safeParse(-1).success).toBe(false);
  });
  it("MoneyNonNegative accepts zero: never negative, so £0 is allowed", () => {
    expect(MoneyNonNegative.safeParse(0).success).toBe(true);
  });
});

describe("Percent", () => {
  it("accepts 0 to 100 with two decimals", () => {
    expect(Percent.safeParse(4.5).success).toBe(true);
    expect(Percent.safeParse(100).success).toBe(true);
  });
  it("rejects out of range and over-precise values", () => {
    expect(Percent.safeParse(-0.01).success).toBe(false);
    expect(Percent.safeParse(100.01).success).toBe(false);
    expect(Percent.safeParse(4.555).success).toBe(false);
  });
});

const takesPension = (v: number) => PensionPercent.safeParse(v).success;

describe("PensionPercent", () => {
  it("keeps four places, so £100 a month on £37,260 comes back to the penny", () => {
    // 1,200 / 37,260 = 3.2206%.
    expect([0, 3.2206, 99.9999, 100].map(takesPension)).toEqual([true, true, true, true]);
    expect([-0.0001, 3.22065, 0.00005, 100.0001].map(takesPension)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("IsoDateTime", () => {
  it("takes a full date and time, and refuses an hour that does not exist or no text", () => {
    expect(IsoDateTime.safeParse("2026-12-20T09:30:00.000Z").success).toBe(true);
    expect(IsoDateTime.safeParse("2026-12-20T25:30:00.000Z").success).toBe(false);
    expect(IsoDateTime.safeParse("").success).toBe(false);
  });
});

describe("a typed name in the stored encrypted format", () => {
  // v<n>, then 24, 32 and any number of lower-case hex digits.
  const stored = `v1:${"0a".repeat(12)}:${"1b".repeat(16)}:2c3d`;

  it("is spotted only when the whole value has that shape", () => {
    expect(looksLikeEncryptedName(stored)).toBe(true);
    expect(looksLikeEncryptedName(stored.replace("v1:", "v12:"))).toBe(true);
    for (const typed of [
      `My ${stored}`,
      `${stored} card`,
      stored.toUpperCase(),
      stored.replace("v1:", "v0:"),
      stored.replace("0a", ""),
      stored.replace("1b", ""),
      stored.slice(0, -4),
    ]) {
      expect([typed, looksLikeEncryptedName(typed)]).toEqual([typed, false]);
    }
  });
});

describe("IsoDate", () => {
  it("accepts real dates and rejects impossible ones", () => {
    expect(IsoDate.safeParse("2026-04-06").success).toBe(true);
    expect(IsoDate.safeParse("2024-02-29").success).toBe(true);
    expect(IsoDate.safeParse("2026-02-30").success).toBe(false);
    expect(IsoDate.safeParse("2026-4-6").success).toBe(false);
  });
  it("rejects month 13 and month 00, which roll into another year", () => {
    // 2026-13-01 would roll to 2027-01-01 and 2026-00-10 to 2025-12-10: the day still matches,
    // but no calendar has a 13th or 0th month.
    expect(IsoDate.safeParse("2026-13-01").success).toBe(false);
    expect(IsoDate.safeParse("2026-00-10").success).toBe(false);
  });
  it("takes the whole value as YYYY-MM-DD, with nothing before or after the date", () => {
    expect(IsoDate.safeParse("x2026-04-06").success).toBe(false);
    expect(IsoDate.safeParse("2026-04-06x").success).toBe(false);
  });
});
