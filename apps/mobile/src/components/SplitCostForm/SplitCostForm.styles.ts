import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    people: { gap: theme.spacing["1"] },
    person: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    // At large text the part goes under the name, so a name is never squeezed into splitting.
    personStacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    name: { flex: 1 },
    nameStacked: { alignSelf: "stretch" },
    // Close to half the row: enough for a six figure amount beside a first name.
    input: { width: "45%" },
    percentage: { width: "30%" },
    inputStacked: { alignSelf: "stretch" },
    actions: { gap: theme.spacing["2"] },
  });
