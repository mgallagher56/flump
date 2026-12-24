import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { inputTextStyle } from "../Text/Text.styles";

/** The box's edge. The text input runs over it, so the input itself is the full 48 high. */
const INPUT_BORDER = CONTROL_BORDER_WIDTH;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    box: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      alignSelf: "stretch",
      columnGap: theme.spacing["2"],
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["density.controlPadX"],
      borderWidth: INPUT_BORDER,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.subtle"],
      // Pressed in like web's inputs (app redesign 2.8): a faint shade at the top, a lit lower edge.
      boxShadow: theme.shadows.inputInset,
    },
    focused: {
      borderColor: theme.colors["border.focusRing"],
      backgroundColor: theme.colors["surface.card"],
    },
    disabled: { backgroundColor: theme.colors["surface.sunken"] },
    // No vertical padding on the affix (as CurrencyInput and PercentInput): at large text sizes
    // body.md's line height plus controlPadY would stretch the box taller than a plain input.
    affix: {
      flexShrink: 1,
    },
    input: {
      ...inputTextStyle(theme),
      flex: 1,
      minWidth: theme.spacing["16"],
      alignSelf: "stretch",
      // The touch target is the input, not the box around it: at least 48 high, over the box's
      // edge, so Android's touch height is 48 dp, not 45 (device check, M1 step 5).
      minHeight: theme.sizes["control.lg"],
      marginVertical: -INPUT_BORDER,
      paddingVertical: theme.spacing["density.controlPadY"],
      color: theme.colors["text.primary"],
      fontVariant: ["tabular-nums"],
    },
  });
