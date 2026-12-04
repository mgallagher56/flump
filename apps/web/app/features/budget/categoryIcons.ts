import { Briefcase, CreditCard, Folder, Home, Landmark, PiggyBank, Zap } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";

const CATEGORY_ICON_MAP: Record<string, IconComponent> = {
  housing: Home,
  bills: Zap,
  expenses: CreditCard,
  savings: PiggyBank,
  income: Briefcase,
  // Debt payments moved here from a spending category (round 4).
  debt: Landmark,
};

/** Line icon for a budget category. Custom categories share the folder icon. */
export const categoryIcon = (category: string): IconComponent =>
  CATEGORY_ICON_MAP[category] ?? Folder;
