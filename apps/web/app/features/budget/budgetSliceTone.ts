import type { BudgetGroupKey } from "@flump/finance-engine";
import type { IconTileTone } from "@repo/ui";

export const BUDGET_SLICE_TONE: Record<BudgetGroupKey, IconTileTone> = {
  housing: "teal",
  debt: "apricot",
  bills: "violet",
  expenses: "rose",
  other: "slate",
};
