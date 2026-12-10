import { etagFor, IsoDate } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { effectiveAnonymize } from "../../auth/scopes.js";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { MAX_WORK_LOG_ROWS } from "../../types.js";
import { round2, sanitiseText } from "./common.js";

const isoDate = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "must be YYYY-MM-DD");

/** The response budget. 500 rows with full-length descriptions fit in it (see the tests). */
const MAX_TOKENS = 40_000;
/** Tokens kept back for the envelope around the rows: provenance, notice, counts. */
const ENVELOPE_RESERVE_TOKENS = 2000;
/**
 * The characters of rows this tool returns. The handler stops adding rows at this budget itself,
 * so the generic cut never drops rows behind rowsTruncated's back (estimateTokens is chars / 4).
 */
const ROW_CHAR_BUDGET = (MAX_TOKENS - ENVELOPE_RESERVE_TOKENS) * 4;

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
    "The user's self-employed work log entries dated between fromDate and toDate: date, hours, hourly rate, amount and whether each is on an invoice, oldest first, up to 500. rowCount counts every entry in the range; rowsTruncated is true when fewer rows came back. Each row has the id and version that stage_changes takes to propose an edit or delete. Descriptions appear only with full read access; client names and notes never do.",
  input: {
    fromDate: isoDate.describe("First day, in the form 2026-04-06"),
    toDate: isoDate.describe("Last day, in the form 2027-04-05"),
    billed: z
      .boolean()
      .optional()
      .describe("true: only entries on an invoice; false: only entries not on one"),
  },
  result,
  maxTokens: MAX_TOKENS,
  async handler(input, ctx) {
    // The schema checks the form; this checks the calendar, so 2026-02-30 is INVALID_ARGUMENT
    // (a calendar refinement in the schema would fail in the SDK, without the error contract).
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
    const anonymise = effectiveAnonymize(ctx.token.anonymizeInstitutions, ctx.token.scopes);
    const key = shortIdKey(ctx.token);
    const page = await ctx.dataProvider.getWorkLogEntries(ctx.token.userId, {
      fromDate: input.fromDate,
      toDate: input.toDate,
      ...(input.billed !== undefined && { billed: input.billed }),
      limit: MAX_WORK_LOG_ROWS,
    });
    const rows = page.entries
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

    const returned = withinBudget(rows.slice(0, MAX_WORK_LOG_ROWS), ROW_CHAR_BUDGET);
    return {
      result: {
        rows: returned,
        rowCount: page.total,
        // Against what is actually returned: the row cap and the size budget both count.
        rowsTruncated: returned.length < page.total,
      },
      provenance: { rows: "work_log_entries" },
      notice: MCP_NOTICE,
    };
  },
});

/** The longest prefix of `rows` whose compact JSON fits in `budget` characters. */
function withinBudget<T>(rows: Array<T>, budget: number): Array<T> {
  let used = 2; // The array's brackets.
  let count = 0;
  for (const row of rows) {
    // The row and the comma before it.
    used += JSON.stringify(row).length + (count === 0 ? 0 : 1);
    if (used > budget) {
      break;
    }
    count += 1;
  }
  return rows.slice(0, count);
}

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listWorkLogResult };
