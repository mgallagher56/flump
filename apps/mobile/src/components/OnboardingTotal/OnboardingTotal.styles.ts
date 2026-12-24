import type { ColorKey } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { TotalPart } from "../../features/onboarding/stepTotal";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const BAR = 12;
const DOT = 8;
const NOTCH = 20;
const NAME_MIN = 120;

/** Each part's fill: what is left or kept leads, in the mint; debt is apricot, never rose. */
export const PART_FILL: Readonly<
  Record<TotalPart["kind"], { readonly colour: ColorKey; readonly opacity: number }>
> = {
  kept: { colour: "chart.series1", opacity: 1 },
  tax: { colour: "border.strong", opacity: 1 },
  studentLoan: { colour: "chart.series3", opacity: 1 },
  pension: { colour: "chart.series6", opacity: 1 },
  home: { colour: "chart.series2", opacity: 1 },
  other: { colour: "chart.series2", opacity: 0.55 },
  owed: { colour: "chart.series3", opacity: 1 },
};

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stub: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["5"],
      paddingTop: theme.spacing["4"],
      paddingBottom: theme.spacing["4"],
      borderWidth: 1,
      borderTopWidth: 0,
      borderColor: theme.colors["material.paper.edge"],
      borderBottomLeftRadius: theme.radii.panel,
      borderBottomRightRadius: theme.radii.panel,
      backgroundColor: theme.colors["primary.subtle"],
      boxShadow: theme.shadows.depth,
    },
    compact: { paddingTop: theme.spacing["2"], paddingBottom: theme.spacing["2"] },
    tear: { position: "absolute", top: 0, left: NOTCH / 2, right: NOTCH / 2 },
    // Half a hole in each edge where the stub tears off, in the page's own colour.
    notch: {
      position: "absolute",
      top: -NOTCH / 2,
      width: NOTCH / 2,
      height: NOTCH,
      borderWidth: 1,
      borderColor: theme.colors["material.paper.edge"],
      backgroundColor: theme.colors["surface.canvas"],
    },
    notchStart: {
      left: -1,
      borderLeftWidth: 0,
      borderTopRightRadius: NOTCH / 2,
      borderBottomRightRadius: NOTCH / 2,
    },
    notchEnd: {
      right: -1,
      borderRightWidth: 0,
      borderTopLeftRadius: NOTCH / 2,
      borderBottomLeftRadius: NOTCH / 2,
    },
    line: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      // The figure's own line, so the total is no taller once there is one.
      minHeight: textStyle("numeric.hero").lineHeight,
    },
    name: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      flexGrow: 1,
      flexBasis: 0,
      // The words wrap before the figure gives up its place at the end of the line.
      minWidth: NAME_MIN,
      columnGap: theme.spacing["2"],
      rowGap: theme.spacing["1"],
    },
    meter: { flexDirection: "row", gap: 3, borderRadius: theme.radii.full, overflow: "hidden" },
    // Room for both bars from the start, so the second makes the total no taller.
    compared: { gap: theme.spacing["1"], minHeight: BAR * 2 + theme.spacing["1"] },
    bar: { minHeight: BAR, flexBasis: 0, borderRadius: 3 },
    // A small amount beside a large one is still a bar, not a sliver.
    barAlone: { flexBasis: "auto", minWidth: BAR * 2, borderRadius: theme.radii.full },
    barEmpty: { flexGrow: 1, backgroundColor: theme.colors.border },
    key: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["4"] },
    keyItem: { flexDirection: "row", alignItems: "center", gap: theme.spacing["1"] },
    dot: { width: DOT, height: DOT, borderRadius: theme.radii.full },
  });
