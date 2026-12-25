import type { ColorKey } from "@flump/tokens/native";
import { Platform, StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import { MOBILE_WIDTH_STEPS } from "../../theme/pageColumn";
import { pressInk } from "../../theme/pressInk";
import type { FixedTextStyleKey } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { IconColor } from "../Icon/Icon.styles";

/** The web Button's variants (packages/ui Button.styles.ts), less the deprecated `destructive`. */
export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "link"
  | "danger"
  | "dangerSubtle"
  | "choice"
  | "choiceStrong";
/**
 * The web sizes, less the deprecated `icon`, and `inline`: a link in running text, web's
 * `basisLink` (NetWorthBasisLine.styles, body.sm, regular weight, underlined, on the text edge).
 * Every size is at least 48 high on a phone.
 */
export type ButtonSize = "sm" | "md" | "lg" | "inline";

interface VariantColours {
  /** `null` is no fill. */
  readonly fill: ColorKey | null;
  readonly label: ColorKey;
  /** `null` is no visible edge. */
  readonly edge: ColorKey | null;
  /**
   * Web's hover look, shown while the button is pressed (a phone has no hover): the fill, and for
   * outline and link the deeper ink. `null` keeps the resting value.
   */
  readonly pressed: {
    readonly fill: ColorKey | null;
    readonly label?: ColorKey;
    readonly edge?: ColorKey;
  };
}

/** The same token pairs as the web recipe, so both platforms draw each variant alike. */
export const VARIANT_COLOURS: Record<ButtonVariant, VariantColours> = {
  primary: {
    fill: "primary.solid",
    label: "primary.foreground",
    edge: null,
    pressed: { fill: "primary.hover" },
  },
  secondary: {
    fill: "surface.card",
    label: "text.primary",
    edge: "border.strong",
    pressed: { fill: "surface.subtle" },
  },
  outline: {
    fill: null,
    label: "primary",
    edge: "primary",
    pressed: { fill: "surface.subtle", label: "primary.emphasis", edge: "primary.emphasis" },
  },
  ghost: {
    fill: null,
    label: "text.primary",
    edge: null,
    pressed: { fill: "surface.subtle" },
  },
  link: {
    fill: null,
    label: "primary",
    edge: null,
    pressed: { fill: null, label: "primary.emphasis" },
  },
  // text.onContrast clears 4.5:1 on the danger fill in both themes (packages/tokens contrast pairs).
  danger: {
    fill: "status.danger.solid",
    label: "text.onContrast",
    edge: null,
    // Web dims the danger fill to 0.9 on hover; the platform's press feedback stands for it.
    pressed: { fill: null },
  },
  dangerSubtle: {
    fill: null,
    label: "status.danger.text",
    edge: "status.danger.border",
    pressed: { fill: "status.danger.bg" },
  },
  // The monthly check-in's choices (A10; web's `checkInButton`): teal outline on the card, its
  // hover (here, pressed) a soft mint fill with the edge moved to primary, never black.
  choice: {
    fill: "surface.card",
    label: "primary",
    edge: "primary.border",
    pressed: { fill: "primary.subtleHover", edge: "primary" },
  },
  // Its Update: the same, resting on the soft mint (`primary.subtle`).
  choiceStrong: {
    fill: "primary.subtle",
    label: "primary",
    edge: "primary.border",
    pressed: { fill: "primary.subtleHover", edge: "primary" },
  },
};

export const ICON_COLOUR: Record<ButtonVariant, IconColor> = {
  primary: "onPrimary",
  secondary: "primary",
  outline: "accent",
  ghost: "primary",
  link: "accent",
  danger: "onHero",
  dangerSubtle: "danger",
  choice: "accent",
  choiceStrong: "accent",
};

/** The check-in's choices draw disabled dashed and grey, so a disabled Update cannot pass for one. */
export const DASHED_WHEN_DISABLED: ReadonlySet<ButtonVariant> = new Set(["choice", "choiceStrong"]);

export const SIZE_TEXT: Record<ButtonSize, FixedTextStyleKey> = {
  sm: "label.md",
  md: "body.md",
  lg: "body.lg",
  inline: "body.sm",
};

/**
 * The widest a button grows on a tablet at the default text size, from the start of its column. A
 * page's column is up to 1200 points wide there, and a button stretched across it is a bar whose
 * words are far from everything they belong to (owner's design review, 22 December 2026).
 */
const TABLET_BUTTON_MAX = 360;

/** The widest a button grows in a window this wide: the whole column on a phone. */
export function buttonMaxWidth(windowWidth: number, textScale: number): number | undefined {
  return windowWidth >= MOBILE_WIDTH_STEPS.tablet
    ? Math.round(TABLET_BUTTON_MAX * Math.max(1, textScale))
    : undefined;
}

/** Each size's side padding. */
const SIDE_PADDING = { sm: "4", md: "6", lg: "8", inline: "0" } as const satisfies Record<
  ButtonSize,
  keyof Theme["spacing"]
>;

/** A button with no visible edge, its words on the edge of its column (`flush`). */
export const flushStart = (theme: Theme, size: ButtonSize) =>
  ({
    alignSelf: "flex-start",
    marginLeft: -(theme.spacing[SIDE_PADDING[size]] + CONTROL_BORDER_WIDTH),
  }) as const;

/** How far a pressed button dims on iOS. */
export const IOS_PRESSED_OPACITY = 0.7;

/** Press feedback (CROSS-PLATFORM section 3): iOS dims the button; Android draws a ripple instead. */
export function pressedStyle(pressed: boolean, os: string): { opacity: number } | null {
  return pressed && os === "ios" ? { opacity: IOS_PRESSED_OPACITY } : null;
}

/** Web's hover look as a pressed style: only the parts the variant changes. */
type PressedColours = { backgroundColor?: string; borderColor?: string };

export function pressedColours(pressed: VariantColours["pressed"], theme: Theme): PressedColours {
  return {
    ...(pressed.fill && { backgroundColor: theme.colors[pressed.fill] }),
    ...(pressed.edge && { borderColor: theme.colors[pressed.edge] }),
  };
}

/** Android's ripple for a variant, in its label's ink, or none on a disabled button. */
export function rippleFor(
  variant: ButtonVariant,
  disabled: boolean,
  theme: Theme,
): ReturnType<typeof pressInk> | undefined {
  return disabled ? undefined : pressInk(theme.colors[VARIANT_COLOURS[variant].label]);
}

export const createStyles = (theme: Theme) => {
  // The web disabled fill: sunken in light, subtle in dark (phone audit P29).
  const disabledFill: ColorKey = theme.scheme === "dark" ? "surface.subtle" : "surface.sunken";
  return StyleSheet.create({
    base: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: theme.spacing["2"],
      borderRadius: theme.radii.xl,
      borderWidth: CONTROL_BORDER_WIDTH,
      borderColor: "transparent",
      paddingVertical: theme.spacing["2"],
      // Android: clips the ripple, drawn over the face, to the rounded corners; the shadow is part
      // of the background, so it stays. iOS has no ripple, and clipping there would cut the shadow.
      ...(Platform.OS === "android" ? { overflow: "hidden" as const } : null),
    },
    sm: { paddingHorizontal: theme.spacing[SIDE_PADDING.sm] },
    md: { paddingHorizontal: theme.spacing[SIDE_PADDING.md] },
    // The web lg is 56 high: one control height and one spacing step.
    lg: {
      paddingHorizontal: theme.spacing[SIDE_PADDING.lg],
      minHeight: theme.sizes["control.lg"] + theme.spacing["2"],
    },
    // On the text edge, in line with everything above and below it: no padding or edge beside the
    // words.
    link: { paddingHorizontal: theme.spacing["0"], borderWidth: 0, alignSelf: "flex-start" },
    inline: { paddingHorizontal: theme.spacing[SIDE_PADDING.inline] },
    // The redesign's medium depth (spec 2.5): the filled primary's lit edge and drop, and the
    // outline and secondary buttons' lit edge (web's app-look.css gives both the outline shadow).
    primaryShadow: { boxShadow: theme.shadows.buttonPrimary },
    outlineShadow: { boxShadow: theme.shadows.buttonOutline },
    disabled: {
      backgroundColor: theme.colors[disabledFill],
      borderColor: theme.colors["border.subtle"],
      boxShadow: undefined,
    },
    disabledQuiet: { backgroundColor: "transparent", borderColor: "transparent" },
    // Web's disabled check-in choice: no fill, a dashed `border.strong` edge, secondary words.
    disabledDashed: {
      backgroundColor: "transparent",
      borderStyle: "dashed",
      borderColor: theme.colors["border.strong"],
    },
    label: { flexShrink: 1, fontWeight: "700", textAlign: "center" },
    // Every line of a pulled back button's words starts on the edge, not only the longest (200% text).
    flushLabel: { textAlign: "left" },
    // A link's words line up on the left when they wrap, as the links listed beside it (200% text).
    linkLabel: { textDecorationLine: "underline", textAlign: "left" },
    // Web's inline link keeps the running text's weight.
    inlineLabel: { fontWeight: "400" },
  });
};
