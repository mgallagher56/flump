import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { RowRoom } from "../InfoTip/InfoTip.styles";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["1"] },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["4"] },
    words: { flex: 1 },
  });

export const labelRoom = (theme: Theme): RowRoom => ({
  above: theme.spacing["3"],
  below: theme.spacing["1"],
  line: theme.textStyles["label.md"].lineHeight,
});
