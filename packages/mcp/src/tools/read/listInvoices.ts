import { etagFor } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { dataSetOn } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { MAX_INVOICE_ROWS } from "../../types.js";
import { round2, sanitiseText } from "./common.js";

const STATUSES = ["draft", "issued", "paid", "void"] as const;

/** The response budget. */
const MAX_TOKENS = 40_000;
/** Tokens kept back for the envelope around the rows: provenance, notice, counts. */
const ENVELOPE_RESERVE_TOKENS = 2000;
/**
 * The characters of rows this tool returns. A draft can hold 200 entries, so the handler stops
 * adding rows at this budget itself, and rowsTruncated stays honest (estimateTokens is chars / 4).
 */
const ROW_CHAR_BUDGET = (MAX_TOKENS - ENVELOPE_RESERVE_TOKENS) * 4;

const OWN_NUMBER_LABEL = "Own number";

const result = z.object({
  rows: z.array(
    z.object({
      /** Short id for stage_changes (inv_...). */
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this invoice. */
      version: z.string(),
      /** The invoice number, sanitised; a neutral label for one the user typed, if anonymised. */
      invoiceNumber: z.string(),
      status: z.enum(STATUSES),
      issueDate: z.string(),
      dueDate: z.string(),
      paidDate: z.string().nullable(),
      lineCount: z.number(),
      subtotalGbp: z.number(),
      /** The VAT rate the user typed, or null when the invoice has no VAT. */
      vatRatePct: z.number().nullable(),
      vatAmountGbp: z.number(),
      totalGbp: z.number(),
      inSelfAssessment: z.boolean().nullable(),
      /** Short ids (wl_...) of the work log entries on the invoice, as list_work_log gives them. */
      workLogIds: z.array(z.string()),
      /** The client's name, sanitised; only when the user has turned on personal details. */
      clientName: z.string().optional(),
    }),
  ),
  rowCount: z.number(),
  rowsTruncated: z.boolean(),
  /**
   * The version stage_changes sends back with an edit of the invoicing settings, or null when the
   * user has saved none yet.
   */
  settingsVersion: z.string().nullable(),
});

export const listInvoices = defineFlumpTool({
  name: "list_invoices",
  title: "Invoices",
  description:
    "The user's invoices, newest issue date first, up to 500: number, status, dates, totals and the work log entries on each, in the order the invoice prints them (by date, whatever order they were sent in). rowCount counts every match; rowsTruncated is true when fewer rows came back. Each row has the id and version that stage_changes takes to propose an edit or delete of a draft, that a draft is issued, that an issued invoice is paid, or that a paid one is added to Self Assessment. inSelfAssessment says whether Flump has added its income to Self Assessment as a tax record, null when that is not shared: the user can also have typed the same income as a record of their own. settingsVersion is the version for an edit of the invoicing settings. A number that is not the current prefix and digits reads Own number, and client names are left out, unless the user has turned on personal details; client email and address never appear.",
  input: {
    status: z.enum(STATUSES).optional().describe("Only invoices with this status, such as draft"),
  },
  result,
  maxTokens: MAX_TOKENS,
  async handler(input, ctx) {
    const anonymise = ctx.token.anonymizeInstitutions;
    const key = shortIdKey(ctx.token);
    const page = await ctx.dataProvider.getInvoices(ctx.token.userId, {
      ...(input.status !== undefined && { status: input.status }),
      limit: MAX_INVOICE_ROWS,
    });
    // Rows are built in order and building stops at the budget: each row costs one HMAC per work
    // log entry (up to 200 a draft), and the rows past the budget are never returned.
    const rows: Array<z.infer<typeof result>["rows"][number]> = [];
    let used = 2; // The array's brackets.
    for (const i of page.invoices.slice(0, MAX_INVOICE_ROWS)) {
      const row = {
        id: shortId(key, "inv", i.id),
        version: etagFor(i.updatedAt),
        invoiceNumber: anonymise && i.ownNumber ? OWN_NUMBER_LABEL : sanitiseText(i.invoiceNumber),
        status: i.status,
        issueDate: String(i.issueDate).slice(0, 10),
        dueDate: String(i.dueDate).slice(0, 10),
        paidDate: i.paidDate === null ? null : String(i.paidDate).slice(0, 10),
        lineCount: i.lineCount,
        subtotalGbp: round2(Number(i.subtotal) || 0),
        vatRatePct: i.vatRatePct,
        vatAmountGbp: round2(Number(i.vatAmount) || 0),
        totalGbp: round2(Number(i.total) || 0),
        inSelfAssessment: dataSetOn(ctx, "selfAssessment") ? i.inSelfAssessment : null,
        workLogIds: i.workLogEntryIds.map((id) => shortId(key, "wl", id)),
        // Free text the user typed: never shown to an anonymised token.
        ...(!anonymise && { clientName: sanitiseText(i.clientName) }),
      };
      used += JSON.stringify(row).length + (rows.length === 0 ? 0 : 1);
      if (used > ROW_CHAR_BUDGET) {
        break;
      }
      rows.push(row);
    }
    return {
      result: {
        rows,
        rowCount: page.total,
        rowsTruncated: rows.length < page.total,
        settingsVersion: page.settingsUpdatedAt === null ? null : etagFor(page.settingsUpdatedAt),
      },
      provenance: { rows: "invoices" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listInvoicesResult };
