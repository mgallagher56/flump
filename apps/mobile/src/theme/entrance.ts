/**
 * The app's one-off motion (STYLE-GUIDE 11.1): something arrives, draws or fills once and then
 * holds still. Everything here ends at 1 (or at its new value) at once when the phone asks for
 * reduced motion, when the person chose Reduce motion, or before the phone has answered, so the
 * finished picture is never waiting on an animation.
 */
import { durations, easings } from "@flump/tokens/native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing } from "react-native";
import { useScreenFocused } from "../navigation/screenFocus";
import { useMotionPreference } from "./MotionProvider/MotionProvider";

/** Whether one-off motion may play: the phone is known to allow it and the person has not chosen Reduce motion. */
export function useMayMove(): boolean {
  const motion = useMotionPreference();
  return !motion.system && !motion.chosen;
}

/**
 * What is drawn while motion is not allowed: a value of its own, never the one that was moving.
 * React Native's driver reports the place an animation had reached when it stops, after any value
 * set on it from here, so a value stopped part-way can come to rest part-way.
 */
const FINISHED = new Animated.Value(1);

/** What has already played on this visit (since the app was opened), by name. */
const played = new Set<string>();

/** Forgets what has played, for a test that needs a new visit. */
export function resetPlayed(): void {
  played.clear();
}

interface EntranceOptions {
  duration: number;
  easing: readonly [number, number, number, number];
  delay?: number;
  /** Plays once per visit under this name. Left out, once each time the component mounts. */
  once?: string;
  /** False: the finished state from the start. */
  enabled?: boolean;
}

/** 0 to 1 once, while the page is in front; 1 from the start when it may not play. */
export function useEntrance({
  duration,
  easing,
  delay = 0,
  once,
  enabled = true,
}: EntranceOptions): Animated.Value {
  const focused = useScreenFocused();
  const plays = useMayMove() && enabled;
  const [progress] = useState(
    () => new Animated.Value(plays && !(once !== undefined && played.has(once)) ? 0 : 1),
  );
  const started = useRef(false);
  // Motion was off at some point since this was drawn: it has been seen finished, so never plays.
  const seenStill = useRef(false);
  const [x1, y1, x2, y2] = easing;
  useEffect(() => {
    if (!plays) {
      seenStill.current = true;
      progress.stopAnimation();
      return;
    }
    if (seenStill.current || (once !== undefined && played.has(once) && !started.current)) {
      progress.setValue(1);
      return;
    }
    if (!focused || started.current) {
      return;
    }
    started.current = true;
    if (once !== undefined) {
      played.add(once);
    }
    Animated.timing(progress, {
      toValue: 1,
      delay,
      duration,
      easing: Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  }, [plays, focused, once, delay, duration, x1, y1, x2, y2, progress]);
  // Effects run again after a clean-up start from the beginning, never stopped part-way.
  useEffect(
    () => () => {
      progress.stopAnimation();
      started.current = false;
    },
    [progress],
  );
  return plays ? progress : FINISHED;
}

/**
 * A share (0 to 1) that fills to its new value over `duration` (`slow`) when it changes, and holds still on
 * first view. A change made while another page is in front plays when the person comes back to
 * this one, so progress made elsewhere is seen. `native` is off for a value the native driver
 * cannot carry (an svg stroke).
 */
export function useFill(
  share: number,
  { native = true, duration = durations.slow }: { native?: boolean; duration?: number } = {},
): Animated.Value {
  const focused = useScreenFocused();
  const moves = useMayMove();
  const [fill] = useState(() => new Animated.Value(share));
  const still = useMemo(() => new Animated.Value(share), [share]);
  const shown = useRef<number | null>(share);
  // Motion was off when this share was last drawn, so it is already seen: set, never filled to.
  const seenStill = useRef(false);
  useEffect(() => {
    if (!moves) {
      seenStill.current = true;
      fill.stopAnimation();
      return;
    }
    if (seenStill.current) {
      seenStill.current = false;
      shown.current = share;
      fill.setValue(share);
      return;
    }
    if (!focused || shown.current === share) {
      return;
    }
    shown.current = share;
    Animated.timing(fill, {
      toValue: share,
      duration,
      easing: Easing.bezier(...easings.standard),
      useNativeDriver: native,
      isInteraction: false,
    }).start();
  }, [share, moves, focused, native, duration, fill]);
  useEffect(
    () => () => {
      fill.stopAnimation();
      shown.current = null;
    },
    [fill],
  );
  return moves ? fill : still;
}
