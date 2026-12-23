import {
  Banknote,
  Building2,
  CreditCard,
  GraduationCap,
  House,
  Layers,
  Percent,
  PoundSterling,
  Receipt,
  Users,
  Wallet,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { ToolIconName } from "./toolCatalog";

/** One icon per tool for both apps. No dollar sign anywhere (E16 PR 11). */
export const TOOL_ICONS: Record<ToolIconName, IconComponent> = {
  layers: Layers,
  "credit-card": CreditCard,
  wallet: Wallet,
  receipt: Receipt,
  users: Users,
  banknote: Banknote,
  house: House,
  "graduation-cap": GraduationCap,
  "pound-sterling": PoundSterling,
  building: Building2,
  percent: Percent,
};
