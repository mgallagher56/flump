import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** One action's width in points; wider at large text, so its words keep whole. */
const ACTION_WIDTH = 92;
const ACTION_WIDTH_LARGE = 144;

export const actionWidth = (largeText: boolean) => (largeText ? ACTION_WIDTH_LARGE : ACTION_WIDTH);

export const createStyles = (theme: Theme, largeText: boolean, actions: number) =>
  StyleSheet.create({
    // The row's own box: the actions wait past its right edge, out of sight.
    window: { overflow: "hidden" },
    // The row, then its actions. The negative margin makes this wider than the window by the
    // actions' width, so they are inside it and can be pressed, and the row keeps its width.
    track: { flexDirection: "row", marginRight: -actionWidth(largeText) * actions },
    row: { flex: 1 },
    actions: { flexDirection: "row" },
    action: {
      width: actionWidth(largeText),
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: theme.spacing["2"],
    },
    main: { backgroundColor: theme.colors["primary.solid"] },
    mainPressed: { backgroundColor: theme.colors["primary.hover"] },
    other: { backgroundColor: theme.colors["surface.sunken"] },
    otherPressed: { backgroundColor: theme.colors["surface.hover"] },
    mainWords: { textAlign: "center", color: theme.colors["primary.foreground"] },
    otherWords: { textAlign: "center", color: theme.colors.primary },
  });
