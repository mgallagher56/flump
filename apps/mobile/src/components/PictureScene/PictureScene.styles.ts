import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Web's check-in scenes (`checkInScene`, `summaryScene`): the picture centred in a band at most
 * 360 wide, a quiet sky orb of 40 in its top left corner and a quiet violet one of 24 at its
 * bottom right. `quiet` is web's OrbImage emphasis, 60%.
 */
export const SCENE_ORBS = {
  left: { size: 40, tone: "sky" },
  right: { size: 24, tone: "violet" },
} as const;
/** How far the finished picture rises into place, in points: web's `sceneRise`. */
export const SETTLE_RISE = 10;
const QUIET_ORB_OPACITY = 0.6;
/** The orb picture is drawn at 140% of its disc, centred, as the header orbs (`OrbGroup`). */
const ORB_PICTURE_SCALE = 1.4;

const disc = (size: number) => ({
  position: "absolute" as const,
  width: size,
  height: size,
  borderRadius: size / 2,
  overflow: "hidden" as const,
  opacity: QUIET_ORB_OPACITY,
});
const picture = (size: number) => ({
  position: "absolute" as const,
  width: size * ORB_PICTURE_SCALE,
  height: size * ORB_PICTURE_SCALE,
  left: (size - size * ORB_PICTURE_SCALE) / 2,
  top: (size - size * ORB_PICTURE_SCALE) / 2,
});

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    scene: {
      alignSelf: "center",
      alignItems: "center",
      justifyContent: "center",
      width: "100%",
      maxWidth: 360,
    },
    picture: { alignSelf: "stretch", alignItems: "center" },
    // Only the finished screen's scene has web's vertical padding (`summaryScene` py 1).
    sceneDone: { paddingVertical: theme.spacing["1"] },
    left: { ...disc(SCENE_ORBS.left.size), left: theme.spacing["2"], top: theme.spacing["2"] },
    leftPicture: picture(SCENE_ORBS.left.size),
    right: {
      ...disc(SCENE_ORBS.right.size),
      right: theme.spacing["3"],
      bottom: theme.spacing["2"],
    },
    rightPicture: picture(SCENE_ORBS.right.size),
  });
