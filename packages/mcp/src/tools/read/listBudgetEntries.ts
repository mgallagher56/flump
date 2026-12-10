import { etagFor } from "@flump/api-contract";
import { anonymousBudgetEntryLabels, MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { effectiveAnonymize } from "../../auth/scopes.js";
import { defineFlumpTool } from "../../define-tool.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { MAX_BUDGET_ENTRY_ROWS } from "../../types.js";
import { budgetCategoryLabeller, round2, sanitiseText } from "./common.js";

const result = z.object({
  rows: z.array(
    z.object({
      /** Short id for stage_changes (bud_...). */
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this entry. */
      version: z.string(),
      /** The entry name, sanitised; a neutral label such as Bills 2 for an anonymised token. */
      name: z.string(),
      /** The category id; a custom category is a neutral label for an anonymised token. */
      category: z.string(),
      /** The stored amount per period. A linked entry stores 0 and reads its figure from the link. */
      amountGbp: z.number(),
      frequency: z.enum(["monthly", "annual", "weekly"]),
      isIncome: z.boolean(),
      isEssential: z.boolean(),
      ownership: z.enum(["sole", "joint"]),
      /** The user's share of a joint entry, 1 to 99; null when sole or linked. */
      sharePercent: z.number().nullable(),
      /** What a linked entry reads its figure from, or null for an ordinary entry. */
      linkKind: z.enum(["take_home", "housing", "savings", "debt"]).nullable(),
    }),
  ),
  rowCount: z.number(),
  rowsTruncated: z.boolean(),
});

const FREQUENCIES = ["monthly", "annual", "weekly"] as const;
type Frequency = (typeof FREQUENCIES)[number];
const frequencyOf = (value: string): Frequency => FREQUENCIES.find((f) => f === value) ?? "monthly";

export const listBudgetEntries = defineFlumpTool({
  name: "list_budget_entries",
  title: "Budget entries",
  description:
    "The user's budget entries as stored, in the order they were added, up to 500: name, category, amount per period, how often, whether each is income or essential, and its ownership and share. rowCount counts every entry; rowsTruncated is true when fewer rows came back. Each row has the id and version that stage_changes takes to propose an edit or delete. A linked entry (linkKind) stores 0 and reads its figure from the user's saved take-home pay, housing payment or an account. Names appear only with full read access, otherwise a neutral label such as Bills 2; notes never do. For monthly totals use get_budget_summary.",
  input: {},
  result,
  maxTokens: 40_000,
  async handler(_input, ctx) {
    const anonymise = effectiveAnonymize(ctx.token.anonymizeInstitutions, ctx.token.scopes);
    const key = shortIdKey(ctx.token);
    const page = await ctx.dataProvider.getBudgetEntries(ctx.token.userId, {
      limit: MAX_BUDGET_ENTRY_ROWS,
    });
    const entries = page.entries.slice(0, MAX_BUDGET_ENTRY_ROWS);
    // Ruling 7: anonymised, neither an entry name nor a custom category name reaches the agent.
    // One labeller per response keeps the numbering consistent.
    const categoryLabel = budgetCategoryLabeller(anonymise);
    const generic = anonymise ? anonymousBudgetEntryLabels(entries) : undefined;
    const rows = entries.map((e, i) => ({
      id: shortId(key, "bud", e.id),
      version: etagFor(e.updatedAt),
      name: generic ? (generic[i] ?? "Entry") : sanitiseText(e.name),
      category: categoryLabel(e.category),
      amountGbp: round2(Number(e.amount) || 0),
      frequency: frequencyOf(e.frequency),
      isIncome: e.isIncome,
      isEssential: e.isEssential,
      ownership: e.ownership === "joint" ? ("joint" as const) : ("sole" as const),
      sharePercent: e.sharePercent ?? null,
      linkKind: e.linkKind ?? null,
    }));
    return {
      result: { rows, rowCount: page.total, rowsTruncated: rows.length < page.total },
      provenance: { rows: "budget_entries" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listBudgetEntriesResult };
