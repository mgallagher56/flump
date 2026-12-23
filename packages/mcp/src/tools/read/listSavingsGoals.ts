import { etagFor } from "@flump/api-contract";
import { isPayoffGoal, MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { MAX_SAVINGS_GOAL_ROWS } from "../../types.js";
import { round2, sanitiseText } from "./common.js";

const result = z.object({
  rows: z.array(
    z.object({
      /** Short id for stage_changes (goal_...). */
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this goal. */
      version: z.string(),
      /** The account's short id, as list_accounts gives it (acc_...). */
      accountId: z.string(),
      targetAmountGbp: z.number().nullable(),
      /** YYYY-MM-DD, or null when none is set. */
      targetDate: z.string().nullable(),
      /** What the goal is for, sanitised; only when the user has turned on personal details. */
      label: z.string().nullable().optional(),
    }),
  ),
  rowCount: z.number(),
});

export const listSavingsGoals = defineFlumpTool({
  name: "list_savings_goals",
  title: "Savings goals",
  description:
    "The user's savings goals, oldest first, up to 100: the account each is on (its short id from list_accounts), the target amount and the target date, each null when not set. An account can hold several goals. Each row has the id and version that stage_changes takes to propose an edit or delete. What a goal is for appears only when the user has turned on personal details, and stage_changes never sets it. A debt's paid-off-by month is not listed here: get_debt_overview has it.",
  input: {},
  result,
  maxTokens: 8000,
  async handler(_input, ctx) {
    const anonymise = ctx.token.anonymizeInstitutions;
    const key = shortIdKey(ctx.token);
    const [allGoals, accounts] = await Promise.all([
      ctx.dataProvider.getSavingsGoals(ctx.token.userId),
      ctx.dataProvider.getAccounts(ctx.token.userId),
    ]);
    // A debt's paid-off-by month is the Debt page's (get_debt_overview), not a savings goal.
    const typeOf = new Map(accounts.map((a) => [String(a.id ?? ""), a.type]));
    const goals = allGoals
      // A goal on an account the user has closed is not one they are working towards.
      .filter((g) => typeOf.has(g.accountId) && !isPayoffGoal(g, typeOf.get(g.accountId)))
      .slice(0, MAX_SAVINGS_GOAL_ROWS);
    const rows = goals.map((g) => ({
      id: shortId(key, "goal", g.id),
      version: etagFor(g.updatedAt),
      accountId: shortId(key, "acc", g.accountId),
      targetAmountGbp: g.targetAmount === null ? null : round2(Number(g.targetAmount)),
      targetDate: g.targetDate === null ? null : String(g.targetDate).slice(0, 10),
      // The user's own words: never shown to an anonymised token.
      ...(!anonymise && { label: g.label === null ? null : sanitiseText(g.label) }),
    }));
    return {
      result: { rows, rowCount: rows.length },
      provenance: { rows: "account_goals" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listSavingsGoalsResult };
