import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's row label (`AreaTabs`): `label.md`, semibold. */
export const LABEL_STYLE = "label.md" as const;

/** `side`: the room either side of the page's column, so the first name starts where its title does. */
export const createStyles = (theme: Theme, side: number) =>
  StyleSheet.create({
    // Edge to edge, with web's hairline under it. The line belongs to the row, not the scrolling
    // names, so it never moves sideways.
    root: {
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      marginBottom: theme.spacing["4"],
    },
    row: { flexDirection: "row", gap: theme.spacing["5"], paddingHorizontal: side },
    // The line under the current name is as wide as the name: the space is between tabs, not in them.
    tab: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      borderBottomWidth: 3,
      borderBottomColor: "transparent",
    },
    // A line as well as a colour, so the current page never rests on colour alone.
    tabCurrent: { borderBottomColor: theme.colors.primary },
    label: { color: theme.colors["text.secondary"], fontWeight: "600" },
    labelCurrent: { color: theme.colors.primary },
    tag: { color: theme.colors["text.secondary"] },
  });
