import { StyleSheet } from "react-native";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch", gap: theme.spacing["3"] },
    // The area's name with its stamp, as a pill above the heading.
    chip: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      flexShrink: 1,
      gap: theme.spacing["2"],
      paddingVertical: theme.spacing["1"],
      paddingLeft: theme.spacing["1"],
      paddingRight: theme.spacing["3"],
      borderRadius: theme.radii.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.card"],
    },
    // Large text: a full round grows with the name's lines until its ends cut across them, so the
    // corners stop at a fixed size.
    chipLarge: { borderRadius: theme.radii.xl },
    chipQuiet: {
      paddingVertical: theme.spacing["0"],
      paddingLeft: theme.spacing["0"],
      borderWidth: 0,
      backgroundColor: "transparent",
    },
    chipLabel: { flexShrink: 1 },
    list: { gap: theme.spacing["2"] },
    point: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["2"] },
    // A box one line tall holding the tick, centred on the point's first line.
    tick: { justifyContent: "center" },
    tickBeforeLayout: { height: textStyle("body.md").lineHeight },
    pointText: { flex: 1 },
    lead: { fontWeight: "600" },
  });
