import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const TILE_MIN = 104;
const TILE_MAX = 176;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    tiles: { flexGrow: 1, gap: theme.spacing["3"] },
    row: {
      flexDirection: "row",
      flexGrow: 1,
      gap: theme.spacing["3"],
      minHeight: TILE_MIN,
      maxHeight: TILE_MAX,
    },
    list: { gap: theme.spacing["2"] },
  });
