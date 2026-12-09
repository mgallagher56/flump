import type { DocumentScene } from "@repo/ui/illustration-data";
import { useMemo } from "react";
import { Image, View } from "react-native";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DocumentPicture } from "../DocumentPicture/DocumentPicture";
import { ORB_IMAGES } from "../OrbGroup/OrbGroup.styles";
import { createStyles, SCENE_ORBS } from "./PictureScene.styles";

export interface PictureSceneProps {
  scene: DocumentScene;
  testID?: string;
}

/**
 * A document picture with two quiet, still orbs beside it, as web's check-in scenes (A11): the
 * check-in's first step and the finished screen. Decorative: hidden from screen readers and from
 * touches. The orbs go where the grain goes (Reduce transparency, Increase contrast); the picture
 * stays. Nothing moves.
 */
export function PictureScene({ scene, testID = "picture-scene" }: PictureSceneProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = usePlainSurfaces();
  return (
    <View
      style={[styles.scene, scene === "check-in-done" ? styles.sceneDone : null]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {/* The picture first, so both orbs paint over it, as on web. */}
      <DocumentPicture scene={scene} size="sm" testID={`${testID}-picture`} />
      {plain ? null : (
        <View style={styles.left} testID={`${testID}-orb-left`}>
          <Image
            source={ORB_IMAGES[SCENE_ORBS.left.tone][theme.scheme]}
            resizeMode="stretch"
            style={styles.leftPicture}
          />
        </View>
      )}
      {plain ? null : (
        <View style={styles.right} testID={`${testID}-orb-right`}>
          <Image
            source={ORB_IMAGES[SCENE_ORBS.right.tone][theme.scheme]}
            resizeMode="stretch"
            style={styles.rightPicture}
          />
        </View>
      )}
    </View>
  );
}
