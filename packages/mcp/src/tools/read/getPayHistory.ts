import { PayHistoryKind } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import { round2 } from "./common.js";

const result = z.object({
  rows: z.array(
    z.object({
      fromMonth: z.string().nullable(),
      kind: PayHistoryKind,
      amountGbp: z.number(),
      current: z.boolean(),
    }),
  ),
});

export const getPayHistory = defineFlumpTool({
  name: "get_pay_history",
  title: "Pay over time",
  description:
    "Each change of the user's own pay that Flump has kept, oldest first, up to 100, as on the Income page. kind says what amountGbp is: salary (a year before tax), hourly (an hour before tax) or take_home (a month after tax). Compare only rows of the same kind. fromMonth is the month it was first paid, YYYY-MM, or null on the oldest when the user has not said. current marks the pay on the profile now. No rows means no change has been kept, not that pay never changed. This only reads: past pay cannot be added, changed or removed here, and a new amount is proposed as a profile_finance edit in stage_changes.",
  input: {},
  result,
  maxTokens: 8000,
  async handler(_input, ctx) {
    const entries = await ctx.dataProvider.getPayHistory(ctx.token.userId);
    const shown =
      (ctx.ukRules ?? true) ? entries : entries.filter(({ kind }) => kind === "take_home");
    return {
      result: {
        rows: shown.map(({ startMonth, kind, amount, current }) => ({
          fromMonth: startMonth,
          kind,
          amountGbp: round2(amount),
          current,
        })),
      },
      provenance: { rows: "pay_history" },
      notice: MCP_NOTICE,
    };
  },
});

export { result as getPayHistoryResult };
