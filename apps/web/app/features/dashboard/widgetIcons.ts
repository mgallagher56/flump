import type { HomeExtraCard } from "@flump/api-contract";
import {
  Banknote,
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  ClipboardList,
  CreditCard,
  Home,
  Landmark,
  Percent,
  PiggyBank,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { DashboardWidgetKey } from "~/utils/pageConfig";

/** One Lucide glyph per dashboard widget. */
export const WIDGET_ICONS: Record<DashboardWidgetKey, IconComponent> = {
  budget: Wallet,
  debt: CreditCard,
  savings: PiggyBank,
  pension: Briefcase,
  retirement: Briefcase,
  mortgage: Home,
  tax: Receipt,
};

/** The same for the cards a person adds, and for one that follows an account. */
export const EXTRA_CARD_ICONS: Record<HomeExtraCard | "account", IconComponent> = {
  income: Banknote,
  leftOver: Wallet,
  billsAhead: Calendar,
  goals: PiggyBank,
  nextDates: CalendarDays,
  breathingRoom: ShieldCheck,
  retirementIncome: Briefcase,
  workLog: ClipboardList,
  taxPot: Receipt,
  groupExpenses: Users,
  allowances: Percent,
  savedPlan: SlidersHorizontal,
  business: Building2,
  account: Landmark,
};
