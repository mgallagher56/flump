import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: { gap: theme.spacing["3"] },
    benefits: { gap: theme.spacing["2"] },
    benefit: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["2"] },
    benefitText: { flex: 1 },
  });
