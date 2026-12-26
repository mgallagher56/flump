import type { HomeExtraCard, HomeSectionKey } from "@flump/api-contract";
import type { IconName } from "../../components/Icon/iconNames";
import type { IconTileTone } from "../../components/IconTile/IconTile.styles";

interface Look {
  icon: IconName;
  tone: IconTileTone;
}

/** Each section card's stamp: the tone is its area's, as on web's Home. */
export const SECTION_CARD_LOOK = {
  debt: { icon: "credit-card", tone: "apricot" },
  mortgage: { icon: "house", tone: "teal" },
  savings: { icon: "piggy-bank", tone: "sage" },
  pension: { icon: "briefcase", tone: "sky" },
  retirement: { icon: "briefcase", tone: "sky" },
  tax: { icon: "receipt", tone: "violet" },
  budget: { icon: "wallet", tone: "rose" },
} as const satisfies Record<HomeSectionKey, Look>;

/** The same for the cards a person adds, and for one that follows an account. */
export const EXTRA_CARD_LOOK: Readonly<Record<HomeExtraCard | "account", Look>> = {
  income: { icon: "banknote", tone: "rose" },
  leftOver: { icon: "wallet", tone: "rose" },
  billsAhead: { icon: "calendar", tone: "rose" },
  goals: { icon: "piggy-bank", tone: "sage" },
  nextDates: { icon: "calendar-days", tone: "teal" },
  breathingRoom: { icon: "shield-check", tone: "rose" },
  retirementIncome: { icon: "briefcase", tone: "sky" },
  workLog: { icon: "clipboard-list", tone: "rose" },
  taxPot: { icon: "receipt", tone: "violet" },
  groupExpenses: { icon: "users", tone: "rose" },
  allowances: { icon: "percent", tone: "sage" },
  savedPlan: { icon: "sliders-horizontal", tone: "rose" },
  business: { icon: "building-2", tone: "rose" },
  account: { icon: "landmark", tone: "sage" },
};
