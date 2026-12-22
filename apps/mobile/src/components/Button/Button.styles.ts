import type { ColorKey } from "@flump/tokens/native";
import { Platform, StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import { MOBILE_WIDTH_STEPS } from "../../theme/pageColumn";
import type { FixedTextStyleKey } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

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
  /** Android's press ripple. iOS dims the button instead (CROSS-PLATFORM section 3). */
  readonly ripple: ColorKey;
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
    ripple: "primary.hover",
    pressed: { fill: "primary.hover" },
  },
  secondary: {
    fill: "surface.card",
    label: "text.primary",
    edge: "border.strong",
    ripple: "surface.subtle",
    pressed: { fill: "surface.subtle" },
  },
  outline: {
    fill: null,
    label: "primary",
    edge: "primary",
    ripple: "surface.subtle",
    pressed: { fill: "surface.subtle", label: "primary.emphasis", edge: "primary.emphasis" },
  },
  ghost: {
    fill: null,
    label: "text.primary",
    edge: null,
    ripple: "surface.subtle",
    pressed: { fill: "surface.subtle" },
  },
  link: {
    fill: null,
    label: "primary",
    edge: null,
    ripple: "surface.subtle",
    pressed: { fill: null, label: "primary.emphasis" },
  },
  // text.onContrast clears 4.5:1 on the danger fill in both themes (packages/tokens contrast pairs).
  danger: {
    fill: "status.danger.solid",
    label: "text.onContrast",
    edge: null,
    ripple: "status.danger.border",
    // Web dims the danger fill to 0.9 on hover; the platform's press feedback stands for it.
    pressed: { fill: null },
  },
  dangerSubtle: {
    fill: null,
    label: "status.danger.text",
    edge: "status.danger.border",
    ripple: "status.danger.bg",
    pressed: { fill: "status.danger.bg" },
  },
  // The monthly check-in's choices (A10; web's `checkInButton`): teal outline on the card, its
  // hover (here, pressed) a soft mint fill with the edge moved to primary, never black.
  choice: {
    fill: "surface.card",
    label: "primary",
    edge: "primary.border",
    ripple: "primary.subtleHover",
    pressed: { fill: "primary.subtleHover", edge: "primary" },
  },
  // Its Update: the same, resting on the soft mint (`primary.subtle`).
  choiceStrong: {
    fill: "primary.subtle",
    label: "primary",
    edge: "primary.border",
    ripple: "primary.subtleHover",
    pressed: { fill: "primary.subtleHover", edge: "primary" },
  },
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

/** Android's ripple for a variant, or none on a disabled button. */
export function rippleFor(
  variant: ButtonVariant,
  disabled: boolean,
  theme: Theme,
): { color: string; foreground: true } | undefined {
  // Foreground: the background's ripple mask is square and the background is not clipped to the
  // rounded corners, so it lit them. Drawn over the face, the base style's clip keeps it rounded.
  return disabled
    ? undefined
    : { color: theme.colors[VARIANT_COLOURS[variant].ripple], foreground: true };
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
    sm: { paddingHorizontal: theme.spacing["4"] },
    md: { paddingHorizontal: theme.spacing["6"] },
    // The web lg is 56 high: one control height and one spacing step.
    lg: {
      paddingHorizontal: theme.spacing["8"],
      minHeight: theme.sizes["control.lg"] + theme.spacing["2"],
    },
    // On the text edge, in line with everything above and below it: no padding or edge beside the
    // words.
    link: { paddingHorizontal: theme.spacing["0"], borderWidth: 0, alignSelf: "flex-start" },
    inline: { paddingHorizontal: theme.spacing["0"] },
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
    label: { fontWeight: "700", textAlign: "center" },
    // A link's words line up on the left when they wrap, as the links listed beside it (200% text).
    linkLabel: { textDecorationLine: "underline", textAlign: "left" },
    // Web's inline link keeps the running text's weight.
    inlineLabel: { fontWeight: "400" },
  });
};
