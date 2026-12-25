import { useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { ActivityIndicator, Platform, useWindowDimensions } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { ButtonsFillContext } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Icon, PlainIcons } from "../Icon/Icon";
import type { IconProps } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import type { PressableProps } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { TokenGradient } from "../TokenGradient/TokenGradient";
import {
  buttonMaxWidth,
  createStyles,
  DASHED_WHEN_DISABLED,
  flushStart,
  ICON_COLOUR,
  pressedColours,
  pressedStyle,
  rippleFor,
  SIZE_TEXT,
  VARIANT_COLOURS,
} from "./Button.styles";
import type { ButtonSize, ButtonVariant } from "./Button.styles";

export interface ButtonProps extends Omit<
  PressableProps,
  "children" | "style" | "accessibilityRole" | "android_ripple"
> {
  /**
   * The words on the button, which are also its accessible name. A prop rather than children, so
   * Oxlint's raw-text rule (flump/no-react-native-raw-text) needs no exemption for Button.
   */
  label: string;
  /** Defaults to `primary`. */
  variant?: ButtonVariant;
  /** Defaults to `md`. */
  size?: ButtonSize;
  /** Waiting on its action: announced as busy, keeps its colours, ignores presses. */
  pending?: boolean;
  /** `link` for a button that goes somewhere. Defaults to `button`. */
  accessibilityRole?: "button" | "link";
  icon?: IconProps["name"];
  /** A picture before the words, such as a company's mark. Decorative: the words are the name. */
  leading?: ReactNode;
  trailing?: ReactNode;
  /**
   * For a `ghost` button at the start of its row or column. Its own side padding cannot be seen, so
   * its words sat in from the edge everything else starts on; this hugs the words and pulls the
   * padding back. `wide` does so only where the button stops short of its column (`buttonMaxWidth`,
   * a tablet's page), and leaves it filling the column, its words centred, on a phone.
   */
  flush?: "start" | "wide";
  /** Layout only (margins, alignment). Colours and sizes come from the variant. */
  style?: StyleProp<ViewStyle>;
}

/**
 * The web Button's variants and sizes on a phone (CROSS-PLATFORM section 3): at least 48 high, a
 * ripple when pressed on Android and a dim on iOS. While pressed it also takes web's hover look
 * (the variant's hover fill, edge and ink), as a phone has no hover; the redesign's shadows come
 * from the `buttonPrimary` and `buttonOutline` tokens, and the primary's lit face from
 * `gradients.buttonPrimary`. A press gives no haptic of its own: what comes of it
 * does (`Toast` saved, `InlineAlert` went wrong).
 */
export function Button({
  label,
  variant = "primary",
  size = "md",
  pending = false,
  disabled = false,
  accessibilityRole = "button",
  accessibilityLabel,
  icon,
  leading,
  trailing,
  flush,
  style,
  ...props
}: ButtonProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const widest = buttonMaxWidth(useWindowDimensions().width, useTextScale());
  const fills = useContext(ButtonsFillContext);
  // A link is words, not a bar: it keeps its column's width to wrap in.
  const maxWidth = variant === "link" || fills ? undefined : widest;
  const pulledBack = flush === "start" || (flush === "wide" && maxWidth !== undefined);
  const colours = VARIANT_COLOURS[variant];
  const quiet = variant === "ghost" || variant === "link";
  const dashed = disabled && DASHED_WHEN_DISABLED.has(variant);
  const labelColour = dashed
    ? theme.colors["text.secondary"]
    : disabled
      ? theme.colors["text.muted"]
      : theme.colors[colours.label];
  const pressedLabel = colours.pressed.label ? theme.colors[colours.pressed.label] : labelColour;
  const shadow =
    variant === "primary"
      ? styles.primaryShadow
      : variant === "outline" || variant === "secondary" || DASHED_WHEN_DISABLED.has(variant)
        ? styles.outlineShadow
        : null;
  // A filled primary button's glyphs stay plain, with no stamp paper (spec 3.5).
  // Whole words: at the largest text a label wraps between words or shrinks, never "Add accou / nt"
  // (M1 step 5, iOS AX5).
  const text = (pressed: boolean) => (
    <Text
      textStyle={SIZE_TEXT[size]}
      wholeWords
      style={[
        styles.label,
        { color: pressed ? pressedLabel : labelColour },
        pulledBack ? styles.flushLabel : null,
        variant === "link" ? styles.linkLabel : null,
        size === "inline" ? styles.inlineLabel : null,
      ]}
    >
      {label}
    </Text>
  );

  const glyph = icon ? (
    <Icon name={icon} size="sm" color={disabled ? "secondary" : ICON_COLOUR[variant]} />
  ) : null;

  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole}
      // Set on the control, not left to the text inside: TalkBack lost a name read from the
      // children across a busy change, and read only "busy" (device check, E12 S9).
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      busy={pending}
      android_ripple={rippleFor(variant, disabled, theme)}
      style={({ pressed }) => [
        styles.base,
        styles[size],
        variant === "link" ? styles.link : null,
        size === "inline" ? styles.inline : null,
        {
          maxWidth,
          backgroundColor: colours.fill ? theme.colors[colours.fill] : "transparent",
          borderColor: colours.edge ? theme.colors[colours.edge] : "transparent",
        },
        shadow,
        pressed ? pressedColours(colours.pressed, theme) : null,
        disabled ? styles.disabled : null,
        disabled && quiet ? styles.disabledQuiet : null,
        dashed ? styles.disabledDashed : null,
        pulledBack ? flushStart(theme, size) : null,
        pressedStyle(pressed, Platform.OS),
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          {/* The filled primary's lit face (`gradients.buttonPrimary`); a disabled button has none. */}
          {variant === "primary" && !disabled ? (
            <TokenGradient
              name="buttonPrimary"
              borderRadius={styles.base.borderRadius - styles.base.borderWidth}
            />
          ) : null}
          {pending ? (
            <ActivityIndicator
              color={labelColour}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          ) : (
            (leading ?? (variant === "primary" ? <PlainIcons>{glyph}</PlainIcons> : glyph))
          )}
          {variant === "primary" ? <PlainIcons>{text(pressed)}</PlainIcons> : text(pressed)}
          {trailing}
        </>
      )}
    </Pressable>
  );
}
