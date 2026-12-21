import { etagFor, IsoDate } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { MAX_PAY_HOURS_ROWS } from "../../types.js";
import { round2 } from "./common.js";

const isoDate = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "must be YYYY-MM-DD");

const result = z.object({
  rows: z.array(
    z.object({
      /** Short id for stage_changes (hrs_...). */
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this stretch. */
      version: z.string(),
      /** First and last day of the stretch, YYYY-MM-DD. */
      periodStart: z.string(),
      periodEnd: z.string(),
      hours: z.number(),
    }),
  ),
  rowCount: z.number(),
  rowsTruncated: z.boolean(),
  /**
   * The hours a week the Pay page works out from the newest stretches (the logged average);
   * null with no log. For hourly pay, the salary is worked out from it.
   */
  loggedHoursAWeek: z.number().nullable(),
});

export const listHoursLog = defineFlumpTool({
  name: "list_hours_log",
  title: "Hours log",
  description:
    "The user's hours log for hourly pay (the weekly or monthly hours on the Pay page): each stretch of days that shares a day with fromDate to toDate, with the hours worked in it, oldest first, up to 500, and the logged hours a week the Pay page works out from the newest stretches. rowCount counts every stretch in the range; rowsTruncated is true when fewer rows came back. Each row has the id and version that stage_changes takes to propose an edit or delete (kind pay_hours_entry).",
  input: {
    fromDate: isoDate.describe("First day, in the form 2026-04-06"),
    toDate: isoDate.describe("Last day, in the form 2027-04-05"),
  },
  result,
  maxTokens: 30_000,
  async handler(input, ctx) {
    for (const field of ["fromDate", "toDate"] as const) {
      if (!IsoDate.safeParse(input[field]).success) {
        throw new FlumpToolError("INVALID_ARGUMENT", `${field} is not a real date.`, {
          field,
          hint: "Give a day that exists, in the form 2026-04-06.",
        });
      }
    }
    if (input.fromDate > input.toDate) {
      throw new FlumpToolError("INVALID_ARGUMENT", "fromDate is after toDate.", {
        field: "fromDate",
        hint: "Give fromDate on or before toDate.",
      });
    }
    const key = shortIdKey(ctx.token);
    const page = await ctx.dataProvider.getPayHours(ctx.token.userId, {
      fromDate: input.fromDate,
      toDate: input.toDate,
      limit: MAX_PAY_HOURS_ROWS,
    });
    const rows = page.entries
      .slice(0, MAX_PAY_HOURS_ROWS)
      .map((e) => ({
        id: shortId(key, "hrs", e.id),
        version: etagFor(e.updatedAt),
        periodStart: String(e.periodStart).slice(0, 10),
        periodEnd: String(e.periodEnd).slice(0, 10),
        hours: round2(Number(e.hours) || 0),
      }))
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart) || a.id.localeCompare(b.id));
    return {
      result: {
        rows,
        rowCount: page.total,
        rowsTruncated: rows.length < page.total,
        loggedHoursAWeek: page.loggedHoursAWeek === null ? null : round2(page.loggedHoursAWeek),
      },
      provenance: { rows: "pay_hours", loggedHoursAWeek: "user_profiles" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listHoursLogResult };
