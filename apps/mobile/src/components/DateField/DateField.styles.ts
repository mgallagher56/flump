import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { inputTextStyle } from "../Text/Text.styles";

const BORDER = CONTROL_BORDER_WIDTH;
/** A tabular digit's width as a share of the font size, with a little room to spare. */
const DIGIT_WIDTH = 0.7;

/**
 * A box wide enough for `chars` digits at the text size in force (the GOV.UK date input's 2, 2
 * and 4 character widths), never narrower than a 48 point target. It grows with the text, so the
 * three boxes wrap rather than clip at large sizes.
 */
export function boxWidth(theme: Theme, chars: number, textScale: number): number {
  const digits = chars * textStyle("body.md").fontSize * DIGIT_WIDTH * textScale;
  return Math.max(
    theme.sizes["control.lg"],
    Math.ceil(digits + 2 * theme.spacing["density.controlPadX"] + 2 * BORDER),
  );
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["2"], alignItems: "flex-start" },
    // The three boxes sit in a row and wrap at large text.
    parts: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    part: { gap: theme.spacing["1"] },
    box: {
      minHeight: theme.sizes["control.lg"],
      // No padding of its own: the input inside carries it, so the input fills the whole box.
      borderWidth: BORDER,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.subtle"],
      // Pressed in like web's inputs (app redesign 2.8): a faint shade at the top, a lit lower edge.
      boxShadow: theme.shadows.inputInset,
      justifyContent: "center",
    },
    focused: {
      borderColor: theme.colors["border.focusRing"],
      backgroundColor: theme.colors["surface.card"],
    },
    disabled: { backgroundColor: theme.colors["surface.sunken"] },
    input: {
      ...inputTextStyle(theme),
      // The input is the touch target: the whole box, edge to edge and at least 48 high, over the
      // box's border (device checks, M1 step 5 and 20 Dec 2026). The side padding is the input's,
      // not the box's: padding on the box left a dead strip each side that ignored taps.
      minHeight: theme.sizes["control.lg"],
      marginVertical: -BORDER,
      marginHorizontal: -BORDER,
      paddingVertical: theme.spacing["density.controlPadY"],
      paddingHorizontal: theme.spacing["density.controlPadX"] + BORDER,
      color: theme.colors["text.primary"],
      fontVariant: ["tabular-nums"],
    },
  });
