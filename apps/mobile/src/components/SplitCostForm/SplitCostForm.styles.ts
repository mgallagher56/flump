import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { BOX } from "../TickBox/TickBox.styles";

const FIRST_NAME_WIDTH = 100;

export const createStyles = (theme: Theme, textScale: number) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    people: { gap: theme.spacing["1"] },
    person: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    personWithPercentage: { flexWrap: "wrap", justifyContent: "flex-end" },
    // At large text the part goes under the name, so a name is never squeezed into splitting.
    personStacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    name: { flexGrow: 1, width: 0 },
    nameWithPercentage: {
      minWidth: BOX + theme.spacing["3"] + FIRST_NAME_WIDTH * textScale,
    },
    nameStacked: { alignSelf: "stretch" },
    // Close to half the row: enough for a six figure amount beside a first name.
    input: { width: "45%" },
    figureWithPercentage: { alignItems: "flex-end" },
    heldFigure: { opacity: 0 },
    widestFigure: { height: 0, opacity: 0 },
    percentage: { width: theme.spacing["32"] },
    inputStacked: { alignSelf: "stretch" },
    actions: { gap: theme.spacing["2"] },
  });
