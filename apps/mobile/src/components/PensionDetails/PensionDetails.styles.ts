import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    header: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["3"] },
    headerText: { flex: 1, gap: theme.spacing["1"] },
    facts: { gap: theme.spacing["3"], paddingTop: theme.spacing["2"] },
    fact: { gap: theme.spacing["1"] },
    factsHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["3"],
    },
    link: { alignSelf: "flex-start" },
    factsTitle: { flexShrink: 1 },
    form: { gap: theme.spacing["4"], paddingTop: theme.spacing["2"] },
    // The fields and the switches one under another, 16 apart: the form's own gap.
    fields: { gap: theme.spacing["4"] },
    buttons: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
