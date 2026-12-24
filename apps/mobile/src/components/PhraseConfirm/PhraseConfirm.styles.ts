import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { inputTextStyle } from "../Text/Text.styles";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["density.gap"], alignSelf: "stretch" },
    input: {
      ...inputTextStyle(theme),
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["density.controlPadX"],
      paddingVertical: theme.spacing["density.controlPadY"],
      borderWidth: CONTROL_BORDER_WIDTH,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.subtle"],
      color: theme.colors["text.primary"],
    },
    inputFocused: {
      borderColor: theme.colors["border.focusRing"],
      backgroundColor: theme.colors["surface.card"],
    },
    inputLocked: { backgroundColor: theme.colors["surface.sunken"] },
  });
