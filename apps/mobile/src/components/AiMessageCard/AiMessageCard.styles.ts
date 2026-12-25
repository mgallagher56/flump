import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Room } from "../../theme/useRoom";
import type { ClusterOrb } from "../OrbCluster/OrbCluster.styles";

const STAGE_MIN = 56;

export const messageOrbs = ({ width, height }: Room): Array<ClusterOrb> => {
  const large = Math.min(Math.max(height * 1.7, width * 0.34), width * 0.6);
  const small = large * 0.42;
  return [
    { tone: "teal", size: large, x: width - large * 0.4, y: height * 0.75 },
    { tone: "sky", size: small, x: width * 0.2, y: Math.max(height - small * 0.3, small / 2) },
  ];
};

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: { flexGrow: 1, padding: theme.spacing["4"] },
    stage: { flexGrow: 1, minHeight: STAGE_MIN, marginHorizontal: -theme.spacing["4"] },
    message: {
      gap: theme.spacing["3"],
      padding: theme.spacing["4"],
      borderWidth: 1,
      borderColor: theme.colors["material.paper.edge"],
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors["material.paper.fill"],
      boxShadow: theme.shadows.paper,
    },
    file: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      padding: theme.spacing["2"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.sunken"],
    },
    fileWords: { flex: 1 },
    more: { alignSelf: "flex-start" },
  });
