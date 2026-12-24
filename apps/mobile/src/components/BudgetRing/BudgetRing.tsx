import { CATEGORIES, shareOfGoingOut } from "@flump/copy/budget";
import type { BudgetGroupKey, BudgetRingSlice } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { TONE_INK } from "../IconTile/IconTile.styles";
import { formatWholePounds, Money } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import {
  BUDGET_SLICE_TONE,
  CHOSEN_THICKNESS,
  createStyles,
  MAX_GROWTH,
  RING_GAP,
  RING_RADIUS,
  RING_SIZE,
  RING_THICKNESS,
  sliceAt,
} from "./BudgetRing.styles";

const LENGTH = 2 * Math.PI * RING_RADIUS;

export interface BudgetRingProps {
  /** The engine's `budgetRingSlices`. */
  slices: ReadonlyArray<BudgetRingSlice>;
  goingOut: number;
  /** The chosen slice, thicker, with its figures in the middle. */
  chosen: BudgetGroupKey | null;
  nameFor: (key: BudgetGroupKey) => string;
  onChoose: (key: BudgetGroupKey) => void;
  testID?: string;
}

/**
 * Web's `BudgetRing`: going out split by category. The list under it is its key and holds every
 * figure in words, so a screen reader reads the middle only. It grows a little with the
 * text, and at large text the words go under it.
 */
export function BudgetRing({
  slices,
  goingOut,
  chosen,
  nameFor,
  onChoose,
  testID = "budget-ring",
}: BudgetRingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const below = useLargeText();
  const textScale = useTextScale();
  const scale = below ? 1 : Math.min(Math.max(1, textScale), MAX_GROWTH);
  const side = RING_SIZE * scale;
  const slice = slices.find(({ key }) => key === chosen);
  const amount = slice ? slice.monthly : goingOut;
  const over = slice ? nameFor(slice.key) : CATEGORIES.goingOut;
  const under = slice ? shareOfGoingOut(slice.share.label) : CATEGORIES.aMonth;
  const middle = (
    <View
      accessible
      accessibilityLabel={`${over}, ${formatWholePounds(amount)}${slice ? ", " : " "}${under}`}
      pointerEvents="none"
      style={[styles.middle, below ? null : styles.inside]}
      testID={`${testID}-middle`}
    >
      <Text
        textStyle="body.sm"
        color="secondary"
        lineClamp={below ? undefined : 2}
        style={styles.centred}
      >
        {over}
      </Text>
      <Money value={amount} size="kpi" />
      <Text textStyle="body.sm" color="secondary" tabular style={styles.centred}>
        {under}
      </Text>
    </View>
  );
  return (
    <View style={styles.base} testID={testID}>
      <View style={{ width: side, height: side }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={side} height={side} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
            {slices.map(({ key, start, end }) => (
              <Circle
                key={key}
                testID={`${testID}-slice-${key}`}
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke={theme.colors[TONE_INK[BUDGET_SLICE_TONE[key]]]}
                strokeWidth={key === chosen ? CHOSEN_THICKNESS : RING_THICKNESS}
                strokeDasharray={`${(end - start) * LENGTH - RING_GAP} ${LENGTH}`}
                strokeDashoffset={-(start * LENGTH + RING_GAP / 2)}
                transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
              />
            ))}
          </Svg>
        </View>
        {below ? null : middle}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.touch}
        >
          <Pressable
            accessible={false}
            hitSlop={12}
            accessibilityLabel={CATEGORIES.title}
            style={styles.touch}
            testID={`${testID}-touch`}
            onPress={({ nativeEvent }) => {
              const key = sliceAt(
                slices,
                nativeEvent.locationX / scale,
                nativeEvent.locationY / scale,
              );
              if (key) {
                onChoose(key);
              }
            }}
          >
            {null}
          </Pressable>
        </View>
      </View>
      {below ? middle : null}
    </View>
  );
}
