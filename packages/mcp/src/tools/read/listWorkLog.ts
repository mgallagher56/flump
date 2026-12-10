import { etagFor } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { effectiveAnonymize } from "../../auth/scopes.js";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { round2, sanitiseText } from "./common.js";

/** Rows returned per call; rowCount always counts every entry in the range. */
export const MAX_WORK_LOG_ROWS = 500;

const isoDate = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "must be YYYY-MM-DD");

const result = z.object({
  rows: z.array(
    z.object({
      /** Short id for stage_changes (wl_...). */
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this entry. */
      version: z.string(),
      date: z.string(),
      hoursWorked: z.number(),
      hourlyRateGbp: z.number(),
      /** Hours times rate, as stored. */
      amountGbp: z.number(),
      /** True when the entry is on an invoice. */
      billed: z.boolean(),
      /** The entry's description, sanitised; only with full read access. */
      description: z.string().optional(),
    }),
  ),
  rowCount: z.number(),
  rowsTruncated: z.boolean(),
});

export const listWorkLog = defineFlumpTool({
  name: "list_work_log",
  title: "Work log",
  description:
    "The user's self-employed work log entries dated between fromDate and toDate: date, hours, hourly rate, amount and whether each is on an invoice, oldest first, up to 500. Each row has the id and version that stage_changes takes to propose an edit or delete. Descriptions appear only with full read access; client names and notes never do.",
  input: {
    fromDate: isoDate.describe("First day, in the form 2026-04-06"),
    toDate: isoDate.describe("Last day, in the form 2027-04-05"),
    billed: z
      .boolean()
      .optional()
      .describe("true: only entries on an invoice; false: only entries not on one"),
  },
  result,
  maxTokens: 30_000,
  async handler(input, ctx) {
    if (input.fromDate > input.toDate) {
      throw new FlumpToolError("INVALID_ARGUMENT", "fromDate is after toDate.", {
        field: "fromDate",
        hint: "Give fromDate on or before toDate.",
      });
    }
    const anonymise = effectiveAnonymize(ctx.token.anonymizeInstitutions, ctx.token.scopes);
    const key = shortIdKey(ctx.token);
    const entries = await ctx.dataProvider.getWorkLogEntries(ctx.token.userId, {
      fromDate: input.fromDate,
      toDate: input.toDate,
      ...(input.billed !== undefined && { billed: input.billed }),
    });
    const rows = entries
      .map((e) => ({
        id: shortId(key, "wl", e.id),
        version: etagFor(e.updatedAt),
        date: String(e.date).slice(0, 10),
        hoursWorked: round2(Number(e.hoursWorked) || 0),
        hourlyRateGbp: round2(Number(e.hourlyRate) || 0),
        amountGbp: round2(Number(e.amount) || 0),
        billed: e.billed,
        // Free text the user typed: never shown to an anonymised token.
        ...(!anonymise && { description: sanitiseText(e.description ?? "") }),
      }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

    return {
      result: {
        rows: rows.slice(0, MAX_WORK_LOG_ROWS),
        rowCount: rows.length,
        rowsTruncated: rows.length > MAX_WORK_LOG_ROWS,
      },
      provenance: { rows: "work_log_entries" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listWorkLogResult };
