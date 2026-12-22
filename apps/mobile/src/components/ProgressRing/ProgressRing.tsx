import { useMemo } from "react";
import { Animated, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useFill } from "../../theme/entrance";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Text } from "../Text/Text";
import { createStyles, RING_SIZE, RING_STROKE } from "./ProgressRing.styles";

/** The filled part, whose length moves when a step is done. */
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface ProgressRingProps {
  /** How many are done. Kept between 0 and `max`. */
  value: number;
  /** How many there are. Anything below 1 counts as 1. */
  max: number;
  /** The ring's name, read with its value ("Setup progress"). */
  label: string;
  /** What is read for the value: web's `valueText` ("2 of 5"). */
  valueText: string;
  testID?: string;
}

/**
 * Web's `ProgressRing`: a small circle filled to the share done, with the count ("2/5") in its
 * middle. The ring and the count are drawn only; a screen reader reads one progress bar with the
 * label and `valueText`. It grows with the text size, so the count never outgrows it. When a
 * step is done the ring fills to its new length once (STYLE-GUIDE 11.1, "Progress fills"),
 * when the person is back on the page; still on first view and with reduced motion.
 */
export function ProgressRing({ value, max, label, valueText, testID }: ProgressRingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const scale = Math.max(1, useTextScale());
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(value, safeMax));
  const size = RING_SIZE * scale;
  const stroke = RING_STROKE * scale;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const fill = useFill(clamped / safeMax, { native: false });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: safeMax, now: clamped, text: valueText }}
      style={styles.root}
      testID={testID}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={theme.colors["border.subtle"]}
          strokeWidth={stroke}
        />
        <AnimatedCircle
          testID={testID && `${testID}-fill`}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={theme.colors.primary}
          strokeWidth={stroke}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={fill.interpolate({
            inputRange: [0, 1],
            outputRange: [circumference, 0],
          })}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.count} pointerEvents="none">
        <Text textStyle="label.sm" tabular>
          {`${clamped}/${safeMax}`}
        </Text>
      </View>
    </View>
  );
}
