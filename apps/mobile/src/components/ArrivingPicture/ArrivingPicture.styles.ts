import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Room } from "../../theme/useRoom";
import type { ClusterOrb } from "../OrbCluster/OrbCluster.styles";

const STAGE_MIN = 120;
const GRID = { width: 340, height: 230 } as const;
const LARGEST = 1.9;

const ORBS: ReadonlyArray<ClusterOrb> = [
  { tone: "teal", size: 200, x: -34, y: 32 },
  { tone: "sky", size: 100, x: 104, y: 22 },
  { tone: "violet", size: 62, x: 34, y: -62 },
  { tone: "rose", size: 30, x: -136, y: -26 },
];

export function arrivingOrbs({ width, height }: Room): Array<ClusterOrb> {
  const scale = Math.min(width / GRID.width, height / GRID.height, LARGEST);
  return ORBS.map(({ tone, size, x, y }) => ({
    tone,
    size: size * scale,
    x: width / 2 + x * scale,
    y: height - (GRID.height / 2 - y) * scale,
  }));
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    figure: { fontVariant: ["tabular-nums"] },
    root: { flexGrow: 1, justifyContent: "center" },
    stage: { flexGrow: 1, minHeight: STAGE_MIN, marginBottom: -theme.spacing["6"] },
    under: { flexGrow: 0.6 },
    paper: {
      marginHorizontal: theme.spacing["4"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors["material.paper.edge"],
      borderRadius: theme.radii.sm,
      backgroundColor: theme.colors["material.paper.fill"],
      boxShadow: theme.shadows.paper,
    },
    tilted: { transform: [{ rotate: "-2deg" }] },
    title: { paddingBottom: theme.spacing["2"] },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["4"],
      paddingVertical: theme.spacing["2"],
    },
  });
