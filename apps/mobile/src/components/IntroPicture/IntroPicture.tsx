import { tourAreaCopy } from "@flump/api-contract";
import type { TourAreaKey } from "@flump/api-contract";
import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useUkRules } from "../../country/ukRules";
import { TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DocumentPicture } from "../DocumentPicture/DocumentPicture";
import { IconTile } from "../IconTile/IconTile";
import { Text } from "../Text/Text";
import { ARROW_BOX, createStyles, TIP_MOTION, TIP_RISE } from "./IntroPicture.styles";

export type IntroPictureProps =
  | {
      /** A tour area's example: its document scene with the note on it. */
      area: TourAreaKey;
      tiles?: never;
      testID?: string;
    }
  | {
      area?: never;
      /** Stamps instead of a scene: the switches screen, a section's intro, Home's help. */
      tiles: ReadonlyArray<IntroTile>;
      testID?: string;
    };

/**
 * Whether the note may move in: only once the phone is known not to ask for reduced motion and the
 * person has not chosen Reduce motion. Until then the final frame shows, so nothing ever jumps.
 */
function useTipMotion(): boolean {
  const motion = useMotionPreference();
  return motion.system === false && !motion.chosen;
}

/** 0 to 1 once, after `delay`, on the tokens' ease; 1 from the start when motion is off. */
function useEntrance(moves: boolean, delay: number): Animated.Value {
  const [progress] = useState(() => new Animated.Value(moves ? 0 : 1));
  useEffect(() => {
    if (!moves) {
      progress.setValue(1);
      return;
    }
    const run = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: TIP_MOTION.duration,
      easing: Easing.bezier(...TIP_MOTION.easing),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [moves, delay, progress]);
  return progress;
}

const rising = (progress: Animated.Value) => ({
  opacity: progress,
  transform: [
    { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [TIP_RISE, 0] }) },
  ],
});

/**
 * The intro's example picture (web's `IntroPicture`): a tour area's document scene, drawn from the
 * same shared scenes and sample figures as web (`DocumentPicture`), with its note under a drawn
 * arrow or as a toast over its foot; or a cluster of stamps. The scene and stamps are decorative,
 * as the words beside them say the same; the note is real text, so a screen reader reads it. The
 * note moves in once from the motion tokens; under reduced motion its final frame shows at once.
 */
export function IntroPicture({ area, tiles, testID }: IntroPictureProps) {
  const ukRules = useUkRules();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const moves = useTipMotion();
  const tipKind = area ? tourAreaCopy(area, ukRules).tipKind : null;
  const arrow = useEntrance(moves && tipKind === "arrow", TIP_MOTION.arrowDelay);
  const note = useEntrance(
    moves && tipKind !== null,
    tipKind === "toast" ? TIP_MOTION.toastDelay : TIP_MOTION.noteDelay,
  );
  if (tiles) {
    return (
      <View
        style={styles.tiles}
        testID={testID}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {tiles.map((tile, index) => (
          // A list of stamps never reorders, and two can be the same stamp, so the place is the key.
          <IconTile key={`tile-${String(index)}`} name={tile.name} tone={tile.tone} />
        ))}
      </View>
    );
  }
  const copy = tourAreaCopy(area, ukRules);
  const visual = TOUR_AREA_VISUAL[area];
  return (
    <View style={styles.root} testID={testID}>
      <View
        style={styles.scene}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <DocumentPicture scene={visual.scene} size="md" testID={testID && `${testID}-scene`} />
      </View>
      {copy.tipKind === "arrow" ? (
        <View style={styles.tipRow}>
          <Animated.View
            style={[styles.arrow, { opacity: arrow }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg width={ARROW_BOX.width} height={ARROW_BOX.height} viewBox="0 0 60 40">
              <Path
                d="M30 38 C 23 28, 23 14, 30 3 M30 3 L 22 10 M30 3 L 38 9"
                fill="none"
                stroke={theme.colors.primary}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.note, rising(note)]} testID={testID && `${testID}-note`}>
            <Text textStyle="label.md" color="onContrast">
              {copy.tip}
            </Text>
          </Animated.View>
        </View>
      ) : (
        <Animated.View style={[styles.toast, rising(note)]} testID={testID && `${testID}-toast`}>
          <IconTile name={visual.tile.name} tone={visual.tile.tone} size={24} />
          <Text textStyle="label.md" style={styles.toastText}>
            {copy.tip}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}
