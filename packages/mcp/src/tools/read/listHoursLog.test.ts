import { afterEach, describe, expect, it } from "vite-plus/test";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN } from "../../testing/client.js";
import type { TestHarness } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { MAX_PAY_HOURS_ROWS } from "../../types.js";
import type { McpPayHoursEntry } from "../../types.js";
import { listHoursLogResult } from "./listHoursLog.js";

const stretch = (
  id: string,
  periodStart: string,
  periodEnd: string,
  hours: number,
): McpPayHoursEntry => ({
  id,
  periodStart,
  periodEnd,
  hours,
  updatedAt: "2026-11-30T09:00:00.000Z",
});

describe("list_hours_log", () => {
  let h: TestHarness;
  afterEach(async () => {
    await h?.close();
  });

  it("lists the stretches that share a day with the range, oldest first, with ids, versions and the average", async () => {
    h = await connectTestClient({
      ...emptyUser,
      payHours: [
        stretch("h-nov", "2026-11-09", "2026-11-15", 40),
        stretch("h-oct", "2026-10-26", "2026-11-01", 37.5),
        stretch("h-before", "2026-10-19", "2026-10-25", 20),
        stretch("h-after", "2026-12-01", "2026-12-07", 10),
      ],
      loggedHoursAWeek: 38.75,
    });
    const out = await callResult(listHoursLogResult, h, "list_hours_log", {
      fromDate: "2026-11-01",
      toDate: "2026-11-30",
    });
    const key = shortIdKey(TEST_TOKEN);
    // h-oct ends on 1 November, the first day of the range, so it shares a day and is listed.
    expect(out.result).toEqual({
      rows: [
        {
          id: shortId(key, "hrs", "h-oct"),
          version: '"2026-11-30T09:00:00.000Z"',
          periodStart: "2026-10-26",
          periodEnd: "2026-11-01",
          hours: 37.5,
        },
        {
          id: shortId(key, "hrs", "h-nov"),
          version: '"2026-11-30T09:00:00.000Z"',
          periodStart: "2026-11-09",
          periodEnd: "2026-11-15",
          hours: 40,
        },
      ],
      rowCount: 2,
      rowsTruncated: false,
      loggedHoursAWeek: 38.75,
    });
    expect(out.provenance).toMatchObject({ rows: "pay_hours", loggedHoursAWeek: "user_profiles" });
  });

  it("caps the rows and says so", async () => {
    const many = Array.from({ length: MAX_PAY_HOURS_ROWS + 1 }, (_, i) => {
      const day = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
      return stretch(`h-${i}`, day, day, 1);
    });
    h = await connectTestClient({ ...emptyUser, payHours: many });
    const out = await callResult(listHoursLogResult, h, "list_hours_log", {
      fromDate: "2020-01-01",
      toDate: "2026-12-31",
    });
    expect(out.result.rows).toHaveLength(MAX_PAY_HOURS_ROWS);
    expect(out.result.rowCount).toBe(MAX_PAY_HOURS_ROWS + 1);
    expect(out.result.rowsTruncated).toBe(true);
    expect(out.result.loggedHoursAWeek).toBeNull();
  });

  it("refuses a date that does not exist and a range that runs backwards", async () => {
    h = await connectTestClient(emptyUser);
    const bad = await h.client.callTool({
      name: "list_hours_log",
      arguments: { fromDate: "2026-02-30", toDate: "2026-03-01" },
    });
    expect(bad.isError).toBe(true);
    expect(JSON.stringify(bad.content)).toContain("fromDate is not a real date.");
    const backwards = await h.client.callTool({
      name: "list_hours_log",
      arguments: { fromDate: "2026-03-02", toDate: "2026-03-01" },
    });
    expect(backwards.isError).toBe(true);
    expect(JSON.stringify(backwards.content)).toContain("fromDate is after toDate.");
  });
});
