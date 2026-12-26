import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["6"] },
    section: { gap: theme.spacing["3"] },
    /** One member above the other on a phone. */
    members: { gap: theme.spacing["3"] },
    /** Side by side from 840, as web's two columns. */
    membersWide: { flexDirection: "row", gap: theme.spacing["4"] },
    memberWide: { flexGrow: 1, width: 0 },
    memberBody: { gap: theme.spacing["2"] },
    form: { gap: theme.spacing["3"] },
    actions: { gap: theme.spacing["2"] },
  });
