import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The section at the foot of the help: its heading, then one group (questions, consent). */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"], alignSelf: "stretch" },
    group: { gap: theme.spacing["3"] },
    fact: { gap: theme.spacing["1"] },
    questions: { gap: theme.spacing["2"] },
    question: { alignSelf: "stretch" },
    buttons: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
