import {
  Briefcase,
  CreditCard,
  Home,
  Landmark,
  PiggyBank,
  Receipt,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { DashboardWidgetKey } from "~/utils/pageConfig";

/** One Lucide glyph per dashboard widget. */
export const WIDGET_ICONS: Record<DashboardWidgetKey, IconComponent> = {
  accounts: Landmark,
  budget: Wallet,
  debt: CreditCard,
  savings: PiggyBank,
  pension: Briefcase,
  retirement: Briefcase,
  mortgage: Home,
  tax: Receipt,
};
