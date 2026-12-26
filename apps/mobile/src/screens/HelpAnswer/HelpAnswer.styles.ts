import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    section: { gap: theme.spacing["3"] },
    question: { gap: theme.spacing["1"] },
    strong: { fontWeight: "600" },
    link: { alignSelf: "flex-start" },
  });
