import { formatCurrency } from "@flump/format";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import type { HomeExtraCardView } from "./homeExtraCards";

/** A card's figure as the list to add from says it, with the badge it carries. */
export type ListedFigure = Pick<HomeExtraCardView, "figure" | "badge">;

/** The amount each section's card shows, by its name in that section's data. */
const AMOUNT_OF: Partial<Record<DashboardWidgetKey, string>> = {
  budget: "monthlyExpenses",
  savings: "totalSavingsBalance",
  pension: "totalPensionBalance",
  mortgage: "mortgageBalance",
  tax: "estimatedTaxDue",
};

/** A section's amount in words, or null when its data does not hold one. */
export function sectionFigure(key: DashboardWidgetKey, data: unknown): ListedFigure | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const amount: unknown = Object.entries(data).find(([name]) => name === AMOUNT_OF[key])?.[1];
  return typeof amount === "number" && Number.isFinite(amount)
    ? { figure: formatCurrency(Math.round(amount)), badge: key === "tax" ? "unverified" : null }
    : null;
}
