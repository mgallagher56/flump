import {
  CreditCard,
  FileText,
  House,
  ListChecks,
  PiggyBank,
  Receipt,
  Sprout,
} from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import type { LearnIconName } from "./learnGuides";

/** One icon per money guide, the same stamp glyphs as the app's areas. */
export const LEARN_ICONS: Record<LearnIconName, IconComponent> = {
  "list-checks": ListChecks,
  "file-text": FileText,
  receipt: Receipt,
  "credit-card": CreditCard,
  house: House,
  "piggy-bank": PiggyBank,
  sprout: Sprout,
};
