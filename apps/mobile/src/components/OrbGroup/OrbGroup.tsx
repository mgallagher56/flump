import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, Image, View } from "react-native";
import { useAmbientMotion } from "../../theme/MotionProvider/MotionProvider";
import type { AmbientMotionState } from "../../theme/MotionProvider/MotionProvider";
import { usePlainSurfaces } from "../../theme/plainSurfaces";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { orbSource } from "../OrbCluster/OrbCluster.styles";
import {
  CROSS_OFFSET,
  createStyles,
  DRIFT_DURATION,
  DRIFT_EASING,
  driftFrames,
  ORB_DRIFT,
  ORB_SLOTS,
  ORB_TONES_BY_AREA,
  showsOrbs,
  slotLayout,
} from "./OrbGroup.styles";
import type { OrbArea, OrbSlot } from "./OrbGroup.styles";

export interface OrbGroupProps {
  /** The screen's area: picks each slot's tone (web's `ORB_TONES_BY_AREA`). */
  area: OrbArea;
  /** Scrolled out of sight with its title: the orbs hold their place until they are back. */
  outOfSight?: boolean;
  /** At most three places for them: the small group's, unless the page draws larger ones. */
  slots?: ReadonlyArray<OrbSlot>;
  testID?: string;
}

const driftEase = Easing.bezier(...DRIFT_EASING);
/** The clock runs at an even speed; the ease is in each orb's frames. */
const steady = (t: number) => t;

/**
 * The cycle clock, 0 to 1 over `durations.drift`, on the native driver. It runs while `running`,
 * holds where it is while `paused` (the app in the background) and goes back to 0 while `still`.
 * Each cycle is its own timing from where the clock stands, so a resumed cycle keeps its speed.
 */
function useDriftClock(state: AmbientMotionState): Animated.Value {
  const [clock] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (state !== "running") {
      clock.stopAnimation();
      if (state === "still") {
        clock.setValue(0);
      }
      return;
    }
    let live = true;
    let current: Animated.CompositeAnimation | undefined;
    const run = (from: number) => {
      current = Animated.timing(clock, {
        toValue: 1,
        duration: (1 - from) * DRIFT_DURATION,
        easing: steady,
        useNativeDriver: true,
        isInteraction: false,
      });
      current.start(({ finished }) => {
        if (finished && live) {
          clock.setValue(0);
          run(0);
        }
      });
    };
    clock.stopAnimation((from) => {
      if (live) {
        run(from);
      }
    });
    return () => {
      live = false;
      current?.stop();
    };
  }, [clock, state]);
  return clock;
}

/**
 * The page title's orbs (A4, G6; web's `OrbGroup` and `OrbImage`, spec 4), top right beside the
 * title: two that run past the page's edge (`titleBubbles`), or a small group of three without
 * their slots, each W1's orb image for the area's tone and the theme. Decoration only:
 * no touches, hidden from screen readers, and gone under Reduce transparency, Increase contrast
 * and High contrast text, as the grain is (`usePlainSurfaces`). Nothing in Settings.
 *
 * They drift slowly (spec 5.2): transform only on the native driver, one 16 second cycle with the
 * drift's sine ease, each orb on its own phase with a 2.5 to 5% size change. At rest under the
 * phone's Reduce Motion and the app's Reduce motion choice; holding their place while the app is in
 * the background (`useAmbientMotion`) or the title is scrolled out of sight.
 */
export function OrbGroup({
  area,
  outOfSight = false,
  slots = ORB_SLOTS,
  testID = "orb-group",
}: OrbGroupProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const plain = usePlainSurfaces();
  const ambient = useAmbientMotion();
  const state = ambient === "running" && outOfSight ? "paused" : ambient;
  const clock = useDriftClock(state);
  const drifts = useMemo(
    () =>
      ORB_DRIFT.map(({ dx, dy, scale, phase }) => {
        const along = clock.interpolate(driftFrames(phase, driftEase));
        // A quarter cycle apart, as web's `driftCross`: the orb circles an ellipse and never stops.
        const upDown = clock.interpolate(driftFrames(phase + CROSS_OFFSET, driftEase));
        return {
          transform: [
            { translateX: along.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
            { translateY: upDown.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
            { scale: along.interpolate({ inputRange: [0, 1], outputRange: [1, scale] }) },
          ],
        };
      }),
    [clock],
  );
  if (plain || !showsOrbs(area)) {
    return null;
  }
  const tones = ORB_TONES_BY_AREA[area];
  return (
    <View
      testID={testID}
      style={styles.group}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {slots.map((slot, index) => {
        const tone = tones[index] ?? tones[0];
        const { box, picture } = slotLayout(slot);
        return (
          <Animated.View
            key={index}
            testID={`${testID}-${index + 1}`}
            style={[styles.orb, box, state === "still" ? null : drifts[index]]}
          >
            <Image
              source={orbSource({ tone, size: slot.size }, theme.scheme)}
              resizeMode="stretch"
              style={[styles.image, picture]}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}
