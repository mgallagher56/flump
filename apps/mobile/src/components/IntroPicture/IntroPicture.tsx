import type { TourAreaKey } from "@flump/api-contract";
import { tourAreaCopy } from "@flump/copy/intro";
import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useUkRules } from "../../country/ukRules";
import { TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { DocumentPicture } from "../DocumentPicture/DocumentPicture";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { IconTile } from "../IconTile/IconTile";
import { OrbCluster } from "../OrbCluster/OrbCluster";
import { Text } from "../Text/Text";
import {
  arrowBox,
  arrowPath,
  createStyles,
  DOCUMENT_MIN,
  PANEL_LOOK,
  panelLayout,
  TIP_MOTION,
  TIP_RISE,
} from "./IntroPicture.styles";

export type IntroPictureProps =
  | {
      /** A tour area's example: its document scene with the note on it. */
      area: TourAreaKey;
      /** Takes the height its column has left (the tour), rather than its own smallest height. */
      fill?: boolean;
      tiles?: never;
      testID?: string;
    }
  | {
      area?: never;
      fill?: never;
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
 * The intro's example picture (web's `IntroPicture`): a tour area's document scene on a panel in
 * the area's colour, from the same shared scenes and sample figures as web (`DocumentPicture`),
 * with its note at the foot and, where the scene has a figure to point at, an arrow up to it; or a
 * cluster of stamps. Only the tour (`fill`) has orbs behind its document. Everything is sized from the panel's own room (`panelLayout`). The scene, orbs
 * and stamps are decorative, as the words beside them say the same; the note is real text, so a
 * screen reader reads it. The note moves in once; under reduced motion its final frame shows at once.
 */
export function IntroPicture({ area, fill = false, tiles, testID }: IntroPictureProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (area) {
    return <AreaPanel area={area} fill={fill} testID={testID} />;
  }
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

function AreaPanel({ area, fill, testID }: { area: TourAreaKey; fill: boolean; testID?: string }) {
  const ukRules = useUkRules();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { ref, room, onLayout } = useRoom();
  const moves = useTipMotion();
  const { tip, tipKind } = tourAreaCopy(area, ukRules);
  const { scene } = TOUR_AREA_VISUAL[area];
  const pointed = tipKind === "arrow";
  const arrow = useEntrance(moves, TIP_MOTION.arrowDelay);
  const note = useEntrance(moves, pointed ? TIP_MOTION.noteDelay : TIP_MOTION.toastDelay);
  const layout = room ? panelLayout(area, scene, room) : null;
  const documentWidth = layout?.documentWidth ?? DOCUMENT_MIN;
  const arrowAt = pointed ? arrowBox(scene, documentWidth) : null;
  return (
    <View
      ref={ref}
      style={[
        styles.panel,
        fill ? styles.panelFill : null,
        layout ? { paddingBottom: layout.foot } : null,
      ]}
      onLayout={onLayout}
      testID={testID}
    >
      <View
        style={styles.backdrop}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.wash, { backgroundColor: theme.colors[PANEL_LOOK[area].tint] }]} />
        <GrainLayer />
        {fill && room && layout ? (
          <OrbCluster orbs={layout.orbs} width={room.width} behindFigures />
        ) : null}
      </View>
      <View
        style={[styles.document, layout ? null : styles.unmeasured]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* A new drawing once the size is known, not the smallest one stretched: Android can show that first. */}
        <DocumentPicture
          key={layout ? "measured" : "smallest"}
          scene={scene}
          width={documentWidth}
          testID={testID && `${testID}-scene`}
        />
        {arrowAt ? (
          <Animated.View
            style={[styles.arrow, arrowAt, { opacity: arrow }]}
            testID={testID && `${testID}-arrow`}
          >
            <Svg width={arrowAt.width} height={arrowAt.height}>
              <Path
                d={arrowPath(arrowAt.height)}
                fill="none"
                stroke={theme.colors.primary}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Animated.View>
        ) : null}
      </View>
      <Animated.View
        style={[
          styles.note,
          pointed ? null : styles.noteOverDocument,
          rising(note),
          layout ? null : styles.unmeasured,
        ]}
        testID={testID && `${testID}-note`}
      >
        <Text textStyle="label.md" color="onContrast">
          {tip}
        </Text>
      </Animated.View>
    </View>
  );
}
