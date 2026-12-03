import { Briefcase, CreditCard, Home, Landmark, PiggyBank, Receipt, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DashboardWidgetKey } from "~/utils/pageConfig";

/** One Lucide glyph per dashboard widget. */
export const WIDGET_ICONS: Record<DashboardWidgetKey, LucideIcon> = {
  accounts: Landmark,
  budget: Wallet,
  debt: CreditCard,
  savings: PiggyBank,
  pension: Briefcase,
  retirement: Briefcase,
  mortgage: Home,
  tax: Receipt,
};
