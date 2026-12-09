import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The Mortgage screen's spacing, as it was inside `MortgageWhatIf` (S11).
    panel: { gap: theme.spacing["3"] },
    result: { gap: theme.spacing["1"] },
    // The estimates screen's tools: one column, the outcome above the inputs (S22).
    newLoan: { gap: theme.spacing["4"] },
  });
