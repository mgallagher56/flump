import { describe, expect, it } from "vite-plus/test";
import { StartWorkTimerRequest, StopWorkTimerRequest } from "./domains/invoicing.js";
import { IsoDateTime } from "./primitives.js";

const accepts = (value: string) => IsoDateTime.safeParse(value).success;

describe("IsoDateTime", () => {
  it.each([
    ["what toISOString writes", "2026-12-20T09:30:00.000Z"],
    ["whole seconds", "2026-12-20T09:30:00Z"],
    ["microseconds, as Postgres keeps", "2026-12-20T09:30:00.123456Z"],
    ["an offset", "2026-06-20T10:30:00+01:00"],
    ["29 February in a leap year", "2028-02-29T00:00:00Z"],
  ])("takes %s", (_name, value) => {
    expect(accepts(value)).toBe(true);
  });

  // `Date.parse` reads the first seven of these, some as a different time from the one written.
  it.each([
    ["30 February, which it moves to 2 March", "2026-02-30T09:00:00.000Z"],
    ["a time with no zone, which it reads in the server's own", "2026-12-20T09:30:00"],
    ["a day with no time", "2026-12-20"],
    ["a time with no seconds", "2026-12-20T09:30Z"],
    ["a date in words", "20 December 2026"],
    ["a bare number", "1"],
    ["a space for the T", "2026-12-20 09:30:00+00"],
    ["an hour that does not exist", "2026-12-20T25:30:00.000Z"],
    ["nothing", ""],
  ])("refuses %s", (_name, value) => {
    expect(accepts(value)).toBe(false);
  });

  it("says what it wants", () => {
    const result = IsoDateTime.safeParse("tomorrow");
    expect(result.error?.issues.map((i) => i.message)).toEqual(["must be a valid ISO date-time"]);
  });
});

describe("a work timer's recorded times", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  it.each([
    ["2026-12-20T09:30:00.000Z", true],
    ["2026-12-20T09:30:00", false],
    ["2026-02-30T09:00:00.000Z", false],
  ])("%s: %s", (at, ok) => {
    const start = { workLogEntryId: id, startedAt: at };
    expect(StartWorkTimerRequest.safeParse(start).success).toBe(ok);
    expect(StopWorkTimerRequest.safeParse({ id, stoppedAt: at }).success).toBe(ok);
  });
});
