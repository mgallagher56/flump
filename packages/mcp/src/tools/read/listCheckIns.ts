import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { MAX_CHECK_IN_ROWS } from "../../types.js";

const result = z.object({
  rows: z.array(
    z.object({
      /** The month the check-in covered, YYYY-MM (UK time). */
      month: z.string(),
      /** completed: the user finished it; started: a balance was saved in it but it was not finished. */
      status: z.enum(["completed", "started"]),
      /** When the user finished it (ISO date and time); null while it is only started. */
      completedAt: z.string().nullable(),
      /** How many of the user's accounts have a month-end balance for that month now. */
      accountsWithBalance: z.number(),
    }),
  ),
  rowCount: z.number(),
  /** The latest month a check-in was finished for, or null when none has been. */
  latestCompletedMonth: z.string().nullable(),
});

export const listCheckIns = defineFlumpTool({
  name: "list_check_ins",
  title: "Check-in history",
  description:
    "The user's monthly check-ins, newest month first, up to 120: the month each covered, whether the user finished it or only started it, when they finished it, and how many of their accounts have a month-end balance for that month. A month can have balances without a check-in (a connected bank or an edit saves them too). No free text.",
  input: {},
  result,
  maxTokens: 6000,
  async handler(_input, ctx) {
    const checkIns = (
      await ctx.dataProvider.getCheckIns(ctx.token.userId, { limit: MAX_CHECK_IN_ROWS })
    ).slice(0, MAX_CHECK_IN_ROWS);
    const rows = checkIns
      .map((c) => ({
        month: c.month,
        status: c.completedAt === null ? ("started" as const) : ("completed" as const),
        completedAt: c.completedAt,
        accountsWithBalance: c.accountsWithBalance,
      }))
      .sort((a, b) => b.month.localeCompare(a.month));
    return {
      result: {
        rows,
        rowCount: rows.length,
        latestCompletedMonth: rows.find((r) => r.status === "completed")?.month ?? null,
      },
      provenance: { rows: "snapshot_checkins", accountsWithBalance: "account_details" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listCheckInsResult };
