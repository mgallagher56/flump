import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { kpiStep } from "../Money/Money.styles";

const GRAPH_ABOVE = 14;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    press: { flexGrow: 1, borderRadius: theme.radii.panel },
    card: { flexGrow: 1, gap: 0, paddingTop: theme.spacing["6"] },
    header: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    title: { flexShrink: 1 },
    text: {
      flexGrow: 1,
      gap: theme.spacing["2"],
      paddingTop: theme.spacing["4"],
      alignItems: "flex-start",
    },
    group: { alignSelf: "stretch", gap: theme.spacing["1"] },
    figureWords: kpiStep(theme),
    note: {
      alignSelf: "flex-start",
      minHeight: theme.sizes["control.lg"],
      justifyContent: "center",
    },
    /** Holds a card's bubbles, cut by its corners. */
    corner: {
      ...StyleSheet.absoluteFill,
      overflow: "hidden",
      borderRadius: theme.radii.panel,
    },
    link: { marginBottom: -theme.spacing["3"] },
    line: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["2"],
      rowGap: theme.spacing["1"],
    },
    lineText: { flexShrink: 1 },
    graph: { paddingTop: GRAPH_ABOVE },
  });
