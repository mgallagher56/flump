import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["3"] },
    // Web's records groups: 16 under the heading, groups well apart (the drawer body's gap).
    group: { gap: theme.spacing["4"] },
    groupHeader: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    groupTitles: { flex: 1, gap: theme.spacing["1"] },
    links: { gap: theme.spacing["1"], alignItems: "flex-start" },
    // At least the 48 point target; the name and count wrap at large text rather than clip.
    sourceRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    // Stacked at large text: the tile and chevron sit level with the name, not mid-row.
    sourceRowStacked: { alignItems: "flex-start" },
    // The name wraps by word; the total keeps its width beside it, or goes under it at large text.
    sourceText: { flex: 1, gap: theme.spacing["1"] },
    sourceTotal: { alignItems: "flex-end", flexShrink: 0 },
    menu: { gap: theme.spacing["2"] },
    menuButton: { alignSelf: "flex-start" },
    /** The workings button keeps its own width, as web's. */
    workingsTrigger: { alignSelf: "flex-start" },
    /** The workings sheet: its title, the workings, the payment dates and Close. */
    workingsSheet: { gap: theme.spacing["5"] },
    menuItems: { gap: theme.spacing["2"], alignItems: "flex-start" },
  });
