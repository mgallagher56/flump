import { etagFor } from "@flump/api-contract";
import { anonymousBudgetEntryLabels, MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { budgetLinkDataSets, dataSetOn } from "../../data-access.js";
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
      linkAccountId: z.string().nullable(),
      /** The first and last month the entry counts, YYYY-MM; null for no limit. */
      startMonth: z.string().nullable(),
      endMonth: z.string().nullable(),
      /** New amounts from later months on; amountGbp counts until the first of them. */
      amountChanges: z.array(z.object({ month: z.string(), amountGbp: z.number() })),
      dueMonths: z.array(z.number()).optional(),
      oneOff: z.boolean().optional(),
      paymentDay: z.number().optional(),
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
    "The user's budget entries as stored, oldest first (entries saved together come in no set order), up to 500: name, category, amount per period, how often, whether each is income or essential, and its ownership and share. rowCount counts every entry; rowsTruncated is true when fewer rows came back. Each row has the id and version that stage_changes takes to propose an edit or delete. A linked entry (linkKind) stores 0 and reads its figure from the user's saved take-home pay, housing payment or an account. For savings and debt, linkAccountId is the short id of that account, as list_accounts gives it: null when none is set or that data is not shared. An entry can count only from startMonth, only up to endMonth, or at new amounts from later months (amountChanges); the user sets those in Flump, stage_changes cannot, and an edit of amount, frequency or linkKind is refused on an entry with amountChanges. A yearly entry can say the months it is paid in (dueMonths). One with oneOff true happens once: amountGbp is the whole cost, set aside evenly from startMonth and due in endMonth. stage_changes cannot set either, and an edit of frequency or linkKind is refused on an entry that has one. paymentDay is the day of the month a cost leaves the account; the user sets it in Flump. Names appear only when the user has turned on personal details, otherwise a neutral label such as Bills 2; notes never do. For monthly totals use get_budget_summary.",
  input: {},
  result,
  maxTokens: 40_000,
  async handler(_input, ctx) {
    const anonymise = ctx.token.anonymizeInstitutions;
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
      linkAccountId:
        (e.linkKind === "savings" || e.linkKind === "debt") &&
        e.linkAccountId !== null &&
        budgetLinkDataSets(e.linkKind, null).every((set) => dataSetOn(ctx, set))
          ? shortId(key, "acc", e.linkAccountId)
          : null,
      startMonth: e.startMonth,
      endMonth: e.endMonth,
      amountChanges: e.amountChanges.map((c) => ({
        month: c.month,
        amountGbp: round2(Number(c.amount) || 0),
      })),
      ...(e.dueMonths.length > 0 && { dueMonths: [...e.dueMonths] }),
      ...(e.oneOff && { oneOff: true }),
      ...(e.paymentDay !== null && { paymentDay: e.paymentDay }),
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
