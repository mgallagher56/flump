import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The two cards one under the other, 16 apart, at every width: the workings open in a sheet, one
 * column as web's `TaxReservePanel` in its dialog.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    body: { gap: theme.spacing["3"] },
    link: { alignSelf: "flex-start" },
  });
