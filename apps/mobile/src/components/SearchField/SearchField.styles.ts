import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { inputTextStyle } from "../Text/Text.styles";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    box: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      minHeight: theme.sizes["control.lg"],
      paddingStart: theme.spacing["density.controlPadX"],
      borderWidth: CONTROL_BORDER_WIDTH,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.inputInset,
    },
    focused: { borderColor: theme.colors["border.focusRing"] },
    input: {
      ...inputTextStyle(theme),
      flex: 1,
      alignSelf: "stretch",
      minHeight: theme.sizes["control.lg"],
      marginVertical: -CONTROL_BORDER_WIDTH,
      paddingHorizontal: theme.spacing["2"],
      paddingVertical: theme.spacing["density.controlPadY"],
      color: theme.colors["text.primary"],
    },
    clear: {
      alignItems: "center",
      justifyContent: "center",
      minWidth: theme.sizes["control.lg"],
      marginVertical: -CONTROL_BORDER_WIDTH,
    },
  });
