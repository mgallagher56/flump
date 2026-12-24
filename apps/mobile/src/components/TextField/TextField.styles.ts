import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { inputTextStyle, scaledTextStyle } from "../Text/Text.styles";

/** A multiline field starts this many lines high and grows to `MULTILINE_MOST_LINES`. */
const MULTILINE_FIRST_LINES = 3;
const MULTILINE_MOST_LINES = 4;

/**
 * A multiline field `lines` lines high at the text size in force (`useTextScale`: the phone's, or a
 * gallery preview's), with the input's padding above and below. The lines are body.md's line
 * height, which the multiline input draws (`multilineInput`), scaled as the phone scales the text.
 */
function multilineHeight(theme: Theme, lines: number, textScale: number): number {
  const line = textStyle("body.md").lineHeight ?? 0;
  return lines * line * textScale + 2 * theme.spacing["density.controlPadY"];
}

/** The box's edge. The text input runs over it, so the input itself is the full 48 high. */
const INPUT_BORDER = CONTROL_BORDER_WIDTH;

export const createStyles = (theme: Theme, textScale: number) =>
  StyleSheet.create({
    box: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "stretch",
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["density.controlPadX"],
      borderWidth: INPUT_BORDER,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.subtle"],
      // Pressed in like web's inputs (app redesign 2.8): a faint shade at the top, a lit lower edge.
      boxShadow: theme.shadows.inputInset,
    },
    multilineBox: { alignItems: "stretch" },
    focused: {
      borderColor: theme.colors["border.focusRing"],
      backgroundColor: theme.colors["surface.card"],
    },
    disabled: { backgroundColor: theme.colors["surface.sunken"] },
    input: {
      ...inputTextStyle(theme),
      flex: 1,
      alignSelf: "stretch",
      // The touch target is the input, not the box around it: at least 48 high, over the box's
      // edge, so Android's touch height is 48 dp, not 45 (device check, M1 step 5).
      minHeight: theme.sizes["control.lg"],
      marginVertical: -INPUT_BORDER,
      paddingVertical: theme.spacing["density.controlPadY"],
      color: theme.colors["text.primary"],
    },
    // Three lines' worth of room to start, the text at the top; it grows with what is typed up to
    // four, then scrolls inside itself, so a long note never pushes its form's buttons under the
    // keyboard (Send feedback, iPhone device check, 12 Dec 2026). Lines at body.md's line height,
    // so at 200% text four lines are still four lines, not two.
    multilineInput: {
      lineHeight: scaledTextStyle("body.md", theme).lineHeight,
      minHeight: multilineHeight(theme, MULTILINE_FIRST_LINES, textScale),
      maxHeight: multilineHeight(theme, MULTILINE_MOST_LINES, textScale),
      textAlignVertical: "top",
    },
  });
