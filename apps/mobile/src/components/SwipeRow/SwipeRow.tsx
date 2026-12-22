import { durations, easings } from "@flump/tokens/native";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Animated, Easing, PanResponder, StyleSheet, View } from "react-native";
import { useMayMove } from "../../theme/entrance";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { actionWidth, createStyles } from "./SwipeRow.styles";

interface SwipeRowAction {
  /** Also its test id's end and its name as a screen reader action. */
  id: string;
  label: string;
  onPress: () => void;
}

export interface SwipeRowProps {
  /** What a swipe to the left shows, the main one first. */
  actions: ReadonlyArray<SwipeRowAction>;
  /** Whether the actions show. The list holds it, so opening one row closes another. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The row. It offers the same actions to a screen reader itself (`accessibilityActions`). */
  children: ReactNode;
  testID?: string;
}

/** Points a finger moves sideways before the row takes the touch, so a tap or a scroll is not taken. */
const CLAIM = 10;
/** How much further across than down it must move. */
const SIDEWAYS = 2;
/** A flick this fast (points a millisecond) opens or closes the row however far it went. */
const FLICK = 0.4;

interface RowNow {
  open: boolean;
  /** How far the row slides to show every action, in points. */
  reach: number;
  mayMove: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The gesture, made once for a row's life and told what is true now by `update`. */
function createSwipe(offset: Animated.Value, first: RowNow) {
  let row = first;
  const settle = () => {
    const toValue = row.open ? -row.reach : 0;
    if (!row.mayMove) {
      offset.setValue(toValue);
      return;
    }
    // On the JS driver: the finger sets this value too, and it can be caught part-way.
    Animated.timing(offset, {
      toValue,
      duration: durations.base,
      easing: Easing.bezier(...easings.enter),
      useNativeDriver: false,
      isInteraction: false,
    }).start();
  };
  // Where the row was when the finger took it, which can be part-way through settling.
  let taken = 0;
  const place = (dx: number) => Math.min(0, Math.max(-row.reach, taken + dx));
  const { panHandlers } = PanResponder.create({
    onMoveShouldSetPanResponder: (_event, { dx, dy }) =>
      Math.abs(dx) > CLAIM &&
      Math.abs(dx) > SIDEWAYS * Math.abs(dy) &&
      // Closed, only a swipe to the left is the row's; the other way stays the phone's Back.
      (row.open || dx < 0),
    onPanResponderGrant: () => {
      offset.stopAnimation((at) => {
        taken = at;
      });
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_event, { dx }) => offset.setValue(place(dx)),
    onPanResponderRelease: (_event, { dx, vx }) => {
      const toOpen = Math.abs(vx) > FLICK ? vx < 0 : place(dx) < -row.reach / 2;
      if (toOpen === row.open) {
        settle();
      } else {
        // The new `open` comes back through `update`, and the row settles there.
        row.onOpenChange(toOpen);
      }
    },
    onPanResponderTerminate: settle,
  });
  return {
    handlers: panHandlers,
    update: (next: RowNow) => {
      const moved = next.open !== row.open || next.reach !== row.reach;
      row = next;
      if (moved) {
        settle();
      }
    },
  };
}

/**
 * A row that slides left under the finger to show its actions (STYLE-GUIDE 11.1, "An account row
 * is swiped"). Let go past half way, or with a flick, it settles open; otherwise it settles back.
 * It is a second way in: everything here is also on the page the row opens. With reduced motion the
 * row still follows the finger, and settles at once.
 */
export function SwipeRow({
  actions,
  open,
  onOpenChange,
  children,
  testID = "swipe-row",
}: SwipeRowProps) {
  const theme = useTheme();
  const largeText = useLargeText();
  const styles = useMemo(
    () => createStyles(theme, largeText, actions.length),
    [theme, largeText, actions.length],
  );
  const mayMove = useMayMove();
  const reach = actionWidth(largeText) * actions.length;
  const [offset] = useState(() => new Animated.Value(open ? -reach : 0));

  const [swipe] = useState(() => createSwipe(offset, { open, reach, mayMove, onOpenChange }));
  useLayoutEffect(() => swipe.update({ open, reach, mayMove, onOpenChange }));
  useEffect(() => () => offset.stopAnimation(), [offset]);

  const close = () => onOpenChange(false);
  return (
    <View style={styles.window} testID={testID}>
      <Animated.View
        style={[styles.track, { transform: [{ translateX: offset }] }]}
        testID={`${testID}-track`}
        {...swipe.handlers}
      >
        <View style={styles.row}>
          {children}
          {open ? (
            // Open, a tap on the row closes it rather than leaving the page. Not for a screen
            // reader, which has the row and its actions without the swipe.
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              testID={`${testID}-close`}
              onPress={close}
            >
              {null}
            </Pressable>
          ) : null}
        </View>
        <View
          style={styles.actions}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? "auto" : "no-hide-descendants"}
          testID={`${testID}-actions`}
        >
          {actions.map((action, index) => (
            <Pressable
              key={action.id}
              // Out of sight, no stop for a hardware keyboard either.
              focusable={open}
              style={({ pressed }) => [
                styles.action,
                index === 0
                  ? pressed
                    ? styles.mainPressed
                    : styles.main
                  : pressed
                    ? styles.otherPressed
                    : styles.other,
              ]}
              testID={`${testID}-${action.id}`}
              onPress={() => {
                close();
                action.onPress();
              }}
            >
              <Text textStyle="label.sm" style={index === 0 ? styles.mainWords : styles.otherWords}>
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}
