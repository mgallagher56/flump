import { StyleSheet } from "react-native";
import { paperHeightAt, paperWidthIn } from "../../illustrations/setUpPapers";
import type { SetUpPaperName } from "../../illustrations/setUpPapers";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { Room } from "../../theme/useRoom";
import type { ClusterOrb } from "../OrbCluster/OrbCluster.styles";
import type { OrbTone } from "../OrbGroup/OrbGroup.styles";

const STAGE_MIN = 104;
const EDGE = 16;
const WIDEST = 0.68;
const TALLEST = 0.94;

export interface ChoicePicture {
  readonly paper: { readonly width: number; readonly top: number };
  readonly orbs: ReadonlyArray<ClusterOrb>;
}

export function choicePicture(
  paper: SetUpPaperName,
  [large, small]: readonly [OrbTone, OrbTone],
  room: Room,
): ChoicePicture {
  const width = paperWidthIn(paper, {
    width: room.width * WIDEST,
    height: room.height * TALLEST,
  });
  const height = paperHeightAt(paper, width);
  const top = Math.max(0, Math.min((room.height - height) / 2, EDGE));
  const big = Math.min(height * 1.05, room.width * 0.55);
  const little = big * 0.34;
  return {
    paper: { width, top },
    orbs: [
      { tone: large, size: big, x: room.width - big * 0.36, y: top + height * 0.42 },
      {
        tone: small,
        size: little,
        x: Math.max(room.width - EDGE - width - little * 0.3, little / 2),
        y: top + little * 0.75,
      },
    ],
  };
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: { flexGrow: 1, flexBasis: 0 },
    stage: { flexGrow: 1, minHeight: STAGE_MIN },
    paper: { position: "absolute", right: EDGE },
    foot: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: theme.spacing["3"],
      padding: theme.spacing["4"],
      paddingTop: theme.spacing["2"],
    },
    words: { flex: 1, alignItems: "flex-start", gap: theme.spacing["1"] },
    chip: {
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["1"],
      borderWidth: 1,
      borderColor: theme.colors["border.strong"],
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors["surface.card"],
    },
    go: {
      width: theme.sizes["control.lg"],
      height: theme.sizes["control.lg"],
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: theme.colors["border.input"],
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["surface.card"],
    },
  });
