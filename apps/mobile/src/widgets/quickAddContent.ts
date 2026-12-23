import type { QuickActionKey } from "@flump/api-contract";
import { PHONE } from "@flump/product";
import { QUICK_ACTION_SHORT_LABELS } from "../copy/homeWidgets";
import { QUICK_ADD_RESTING } from "./quickAddResting";
import type { QuickAddAction, QuickAddProps } from "./quickAddResting";

/** Each action's drawing: a glyph from packages/icons/svg on Android, Apple's own symbol on iOS. */
export const QUICK_ACTION_ART: Readonly<
  Record<QuickActionKey, { readonly glyph: string; readonly symbol: QuickAddAction["symbol"] }>
> = {
  addAccount: { glyph: "landmark", symbol: "building.columns" },
  addExpense: { glyph: "receipt", symbol: "cart" },
  logWork: { glyph: "briefcase", symbol: "briefcase" },
  checkIn: { glyph: "calendar-check", symbol: "calendar" },
  addDebt: { glyph: "credit-card", symbol: "creditcard" },
  addPensionPot: { glyph: "coins", symbol: "hourglass" },
  addSavingsAccount: { glyph: "piggy-bank", symbol: "banknote" },
};

/** A glyph's Android drawable, as app.config.ts names it: resource names hold no hyphens. */
const widgetDrawable = (glyph: string) => `flump_widget_${glyph.replaceAll("-", "_")}`;

/** What the widget is handed for these quick actions; with none, it only offers to open the app. */
export function quickAddProps(keys: ReadonlyArray<QuickActionKey>): QuickAddProps {
  return {
    ...QUICK_ADD_RESTING,
    actions: keys.map((key) => ({
      key,
      label: QUICK_ACTION_SHORT_LABELS[key],
      // `redirectSystemPath` sends it to the action's form.
      url: `${PHONE.scheme}://quick/${key}`,
      drawable: widgetDrawable(QUICK_ACTION_ART[key].glyph),
      symbol: QUICK_ACTION_ART[key].symbol,
    })),
  };
}
