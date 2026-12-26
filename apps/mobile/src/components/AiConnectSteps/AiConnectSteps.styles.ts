import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";

const NUMBER = 30;

export const createStyles = (theme: Theme, textScale: number) =>
  StyleSheet.create({
    step: {
      flexDirection: "row",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["3"],
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.border },
    number: {
      minWidth: NUMBER,
      minHeight: NUMBER,
      alignSelf: "flex-start",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["primary.subtle"],
    },
    words: { flex: 1, gap: theme.spacing["1"] },
    address: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
      marginTop: theme.spacing["1"],
      paddingLeft: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors["border.input"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.sunken"],
    },
    addressWords: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: theme.spacing["32"] * Math.min(textScale, LARGE_TEXT_SCALE),
    },
    copy: { paddingHorizontal: theme.spacing["3"] },
  });
