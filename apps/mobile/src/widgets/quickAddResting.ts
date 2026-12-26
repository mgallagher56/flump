import type { ImageProps } from "@expo/ui/swift-ui";
import type { QuickActionKey } from "@flump/api-contract";
import { scheme } from "../../../../packages/product/dist/phone";
import { dark, fontSizes, light } from "../../../../packages/tokens/dist/native.generated";
import type { NativeTheme } from "../../../../packages/tokens/dist/native.generated";
import { QUICK_ADD_WIDGET_COPY } from "../copy/homeWidgets";

/**
 * The Quick add widget before the app has said anything: a widget added to the home screen before
 * Flump was ever opened, and one left after sign-out. The phone's build draws it from this file by
 * itself, where an import by package name is an empty module, so everything here is a type, a literal
 * or a relative import, the design tokens included (their built file, the one copy the app bundles).
 *
 * A widget is drawn outside the app, by a small engine that sees nothing but these values, and the
 * phone keeps them unsealed: they must never hold a figure, a name or anything a person typed.
 */

/** The widget's name in app.config.ts and in the phone's own records: never change it once out. */
export const QUICK_ADD_WIDGET = "FlumpQuickAdd";

interface QuickAddColours {
  readonly card: string;
  readonly ink: string;
  readonly muted: string;
  readonly tile: string;
  readonly mark: string;
}

export interface QuickAddAction {
  readonly key: QuickActionKey;
  readonly label: string;
  readonly url: string;
  /** The Android drawable. */
  readonly drawable: string;
  /** Apple's own symbol, by name. */
  readonly symbol: NonNullable<ImageProps["systemName"]>;
}

export interface QuickAddProps {
  readonly open: string;
  readonly openHint: string;
  readonly openUrl: string;
  /** Up to four. None: the widget only opens the app. */
  readonly actions: ReadonlyArray<QuickAddAction>;
  /** How much larger than usual the phone's text is, on Android: a widget cannot ask. 1: as usual. */
  readonly textScale: number;
  /** Android's letter size for a label, from the app's own scale. */
  readonly labelSize: number;
  readonly light: QuickAddColours;
  readonly dark: QuickAddColours;
}

const colours = ({ colors }: NativeTheme): QuickAddColours => ({
  card: colors["surface.card"],
  ink: colors["text.primary"],
  muted: colors["text.muted"],
  tile: colors["primary.subtle"],
  mark: colors.primary,
});

export const QUICK_ADD_RESTING: QuickAddProps = {
  open: QUICK_ADD_WIDGET_COPY.open,
  openHint: QUICK_ADD_WIDGET_COPY.openHint,
  openUrl: `${scheme}://`,
  actions: [],
  textScale: 1,
  labelSize: fontSizes.xs,
  light: colours(light),
  dark: colours(dark),
};
