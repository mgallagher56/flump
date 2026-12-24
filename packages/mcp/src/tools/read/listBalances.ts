import { etagFor } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { parseMonth } from "../../provider/in-memory.js";
import { shortId, shortIdIndex, shortIdKey } from "../../short-ids.js";
import { MAX_BALANCE_ROWS } from "../../types.js";
import { round2 } from "./common.js";
import { safeSnapshotSource } from "./getBalanceHistory.js";

const MONTH = z
  .string()
  .regex(/^(19|2[01])\d{2}-(0[1-9]|1[0-2])$/, "Use YYYY-MM from 1900 to 2199, such as 2025-04");

const result = z.object({
  rows: z.array(
    z.object({
      /** Short id for stage_changes (bal_...). */
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this balance. */
      version: z.string(),
      /** The account's short id, as list_accounts gives it (acc_...). */
      accountId: z.string(),
      /** "YYYY-MM". */
      month: z.string(),
      /** As stored: a debt or mortgage is negative. */
      valueGbp: z.number(),
      /** How the value was recorded, such as manual, connected (from the bank) or agent. */
      source: z.string(),
    }),
  ),
  rowCount: z.number(),
  rowsTruncated: z.boolean(),
});

export const listBalances = defineFlumpTool({
  name: "list_balances",
  title: "Month-end balances",
  description:
    "The month-end balances recorded for the user's accounts between fromMonth and toMonth, oldest month first, up to 500: the account's short id, the month, the value as stored (a debt or mortgage is negative) and how it was recorded. rowCount counts every match; rowsTruncated is true when fewer rows came back. Each row has the id and version that stage_changes takes to propose an edit or delete of that month's balance. A month with no row has no balance recorded: propose an add. On a bank-connected account (bankConnected in list_accounts) only the current month and months before the bank's first one can be added or edited, and none deleted. For trends use get_balance_history.",
  input: {
    fromMonth: MONTH.describe("First month, in the form 2025-04"),
    toMonth: MONTH.describe("Last month, in the form 2026-03"),
    accountIds: z
      .array(z.string().max(40))
      .max(50)
      .optional()
      .describe("Only these accounts (short ids from list_accounts)"),
  },
  result,
  maxTokens: 30_000,
  async handler(input, ctx) {
    const from = parseMonth(input.fromMonth);
    const to = parseMonth(input.toMonth);
    if (from === null || to === null || from > to) {
      throw new FlumpToolError("INVALID_ARGUMENT", "fromMonth is after toMonth.", {
        field: "fromMonth",
        hint: "Give fromMonth on or before toMonth.",
      });
    }
    const key = shortIdKey(ctx.token);
    const accounts = await ctx.dataProvider.getAccounts(ctx.token.userId);
    const ids = accounts.flatMap((a) => (a.id ? [{ id: String(a.id) }] : []));
    let accountIds: Array<string> | undefined;
    if (input.accountIds) {
      // Only the user's own accounts resolve; a truncated-hash collision is never guessed.
      const index = shortIdIndex(key, "acc", ids);
      accountIds = input.accountIds.map((short) => {
        const matches = index.get(short) ?? [];
        const [match] = matches;
        if (matches.length !== 1 || match === undefined) {
          throw new FlumpToolError("NOT_FOUND", "An account id was not recognised.", {
            field: "accountIds",
            hint: "Use the short ids returned by list_accounts.",
          });
        }
        return match;
      });
    }
    const page = await ctx.dataProvider.getBalances(ctx.token.userId, {
      from: input.fromMonth,
      to: input.toMonth,
      ...(accountIds && { accountIds }),
      limit: MAX_BALANCE_ROWS,
    });
    const rows = page.balances.slice(0, MAX_BALANCE_ROWS).map((b) => ({
      id: shortId(key, "bal", b.id),
      version: etagFor(b.updatedAt),
      accountId: shortId(key, "acc", b.accountId),
      month: `${b.year}-${String(b.month).padStart(2, "0")}`,
      valueGbp: round2(Number(b.value) || 0),
      source: safeSnapshotSource(b.source),
    }));
    return {
      result: { rows, rowCount: page.total, rowsTruncated: rows.length < page.total },
      provenance: { rows: "account_history" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listBalancesResult };
