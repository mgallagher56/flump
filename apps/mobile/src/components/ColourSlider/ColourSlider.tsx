import { useId, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { AccessibilityActionEvent } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTouchPoint } from "../ColourWheel/useTouchPoint";
import { Text } from "../Text/Text";
import { createStyles, THUMB } from "./ColourSlider.styles";

export interface ColourSliderProps {
  label: string;
  value: number;
  max: number;
  /** How far a screen reader's one swipe moves it. */
  step: number;
  /** What a screen reader says for the value. */
  valueText: string;
  /** The colours along it, evenly spaced. */
  colours: ReadonlyArray<string>;
  onChange: (value: number) => void;
  testID?: string;
}

const ACTIONS = [{ name: "increment" }, { name: "decrement" }] as const;

/** One of the colour wheel's two directions: press or drag along it, or swipe with a screen reader. */
export function ColourSlider({
  label,
  value,
  max,
  step,
  valueText,
  colours,
  onChange,
  testID,
}: ColourSliderProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const track = useId();
  const [width, setWidth] = useState(0);
  const set = (next: number) => onChange(Math.min(max, Math.max(0, Math.round(next))));
  const touch = useTouchPoint(
    ({ x }) => {
      if (width > THUMB) {
        set(((x - THUMB / 2) / (width - THUMB)) * max);
      }
    },
    { sideways: true },
  );
  return (
    <View style={styles.root}>
      <Text
        textStyle="label.md"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {label}
      </Text>
      <View style={styles.control}>
        <View pointerEvents="none">
          <View style={styles.track}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id={track} x1="0" y1="0" x2="1" y2="0">
                  {colours.map((colour, at) => (
                    <Stop key={at} offset={at / (colours.length - 1)} stopColor={colour} />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill={`url(#${track})`} />
            </Svg>
          </View>
          <View style={styles.rail}>
            <View style={[styles.thumb, { left: `${(value / max) * 100}%` }]} />
          </View>
        </View>
        {/* Empty, and over the drawing: on Android a part inside it that takes no touches would stop TalkBack from finding the slider under a finger. */}
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max, now: value, text: valueText }}
          accessibilityActions={ACTIONS}
          onAccessibilityAction={({ nativeEvent }: AccessibilityActionEvent) =>
            set(value + (nativeEvent.actionName === "increment" ? step : -step))
          }
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={StyleSheet.absoluteFill}
          testID={testID}
          {...touch}
        />
      </View>
    </View>
  );
}
