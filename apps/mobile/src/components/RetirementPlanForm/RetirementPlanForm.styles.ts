import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    group: { gap: theme.spacing["2"] },
    budgetList: { gap: theme.spacing["3"] },
    budgetLine: { gap: theme.spacing["2"] },
    budgetLineHeader: { gap: theme.spacing["1"] },
    accountsList: { gap: theme.spacing["1"] },
    spendingStep: {
      gap: theme.spacing["3"],
      paddingTop: theme.spacing["2"],
    },
    link: { alignSelf: "flex-start" },
  });
