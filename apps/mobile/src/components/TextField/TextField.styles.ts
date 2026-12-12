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
      alignItems: "center",
      alignSelf: "stretch",
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["density.controlPadX"],
      borderWidth: INPUT_BORDER,
      borderRadius: theme.radii.control,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.card"],
      // Pressed in like web's inputs (app redesign 2.8): a faint shade at the top, a lit lower edge.
      boxShadow: theme.shadows.inputInset,
    },
    multilineBox: { alignItems: "stretch" },
    focused: { borderColor: theme.colors["border.focusRing"] },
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
    // keyboard (Send feedback, iPhone device check, 12 Dec 2026).
    multilineInput: {
      minHeight: theme.sizes["control.lg"] * 3,
      maxHeight: theme.sizes["control.lg"] * 4,
      textAlignVertical: "top",
    },
  });
