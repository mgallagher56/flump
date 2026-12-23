import { describe, expect, it } from "vite-plus/test";
import { longUkDate, longUkMoment } from "./uk-date-words";

describe("longUkDate", () => {
  it("writes a UK day in words", () => {
    expect(longUkDate("2026-12-25")).toBe("25 December 2026");
    expect(longUkDate("2027-06-01")).toBe("1 June 2027");
  });
});

describe("longUkMoment", () => {
  it("reads the UK clock, in summer and winter", () => {
    expect(longUkMoment(new Date("2026-07-01T23:05:00.000Z"))).toBe("2 July 2026 at 00:05");
    expect(longUkMoment(new Date("2026-12-31T23:59:00.000Z"))).toBe("31 December 2026 at 23:59");
  });
});
