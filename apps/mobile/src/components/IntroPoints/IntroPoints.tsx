import { useMemo, useState } from "react";
import type { ReactNode, Ref } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { IntroTile } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Icon } from "../Icon/Icon";
import { MAX_ICON_SCALE } from "../Icon/Icon.styles";
import { IconTile } from "../IconTile/IconTile";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./IntroPoints.styles";

export interface IntroPointsProps {
  /** The chip above the heading: the area's or section's name with its stamp. */
  chip?: { readonly label: string; readonly tile: IntroTile } | null;
  heading: string | null;
  /**
   * The heading is read as a heading (the default). Off where a sheet's own title already says the
   * same words, so they are read once.
   */
  headingRole?: "header" | "none";
  /** For moving screen reader focus to the heading (the tour's next screen). */
  headingRef?: Ref<TextRef>;
  points: ReadonlyArray<string>;
  /** Anything above the chip, such as the tour's step counter. */
  before?: ReactNode;
  /** The tour's look: the chip with no pill round it, and plain ticks. */
  quiet?: boolean;
  testID?: string;
}

/**
 * The intro's words (web's `IntroPoints`): an area chip, the heading and the ticked points (two or
 * three). The chip's stamp and the ticks are decorative; the words carry it all.
 */
export function IntroPoints({
  chip,
  heading,
  headingRole = "header",
  headingRef,
  points,
  before,
  quiet = false,
  testID,
}: IntroPointsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.root} testID={testID}>
      {before}
      {chip ? <IntroChip chip={chip} quiet={quiet} testID={testID && `${testID}-chip`} /> : null}
      {heading === null ? null : (
        <Text
          ref={headingRef}
          textStyle="heading.lg"
          accessibilityRole={headingRole === "header" ? "header" : undefined}
          accessibilityElementsHidden={headingRole === "none"}
          importantForAccessibility={headingRole === "none" ? "no-hide-descendants" : undefined}
        >
          {heading}
        </Text>
      )}
      <TickedPoints points={points} quiet={quiet} />
    </View>
  );
}

export type TickedPoint = string | { readonly lead: string; readonly rest: string };

/** A list of ticked points; the ticks are decorative. */
export function TickedPoints({
  points,
  quiet = false,
}: {
  points: ReadonlyArray<TickedPoint>;
  quiet?: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.list}>
      {points.map((point) => (
        <Point
          key={typeof point === "string" ? point : point.lead}
          point={point}
          plainTick={quiet}
          styles={styles}
        />
      ))}
    </View>
  );
}

const PLAIN_TICK = 18;

function PlainTick() {
  const theme = useTheme();
  const side = PLAIN_TICK * Math.min(Math.max(useTextScale(), 1), MAX_ICON_SCALE);
  return (
    <Svg width={side} height={side} viewBox="0 0 24 24">
      <Path
        d="M20 6 9 17l-5-5"
        fill="none"
        stroke={theme.colors.primary}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function IntroChip({
  chip,
  quiet = false,
  testID,
}: {
  chip: { readonly label: string; readonly tile: IntroTile };
  quiet?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  const largeText = useLargeText();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View
      style={[styles.chip, largeText ? styles.chipLarge : null, quiet ? styles.chipQuiet : null]}
      testID={testID}
    >
      <IconTile name={chip.tile.name} tone={chip.tile.tone} size={24} />
      <Text textStyle="label.md" color={quiet ? "secondary" : undefined} style={styles.chipLabel}>
        {chip.label}
      </Text>
    </View>
  );
}

/**
 * One ticked point. The tick sits in a box as tall as the point's first drawn line, centred in it,
 * so it stays on that line's centre at any text size (the system's text size changes the line
 * height, so a fixed offset cannot do it). The line height is the token's until the text is laid out.
 */
function Point({
  point,
  plainTick,
  styles,
}: {
  point: TickedPoint;
  plainTick: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  const [firstLineHeight, setFirstLineHeight] = useState<number | null>(null);
  return (
    <View style={styles.point}>
      <View
        style={[
          styles.tick,
          firstLineHeight === null ? styles.tickBeforeLayout : { height: firstLineHeight },
        ]}
      >
        {plainTick ? <PlainTick /> : <Icon name="circle-check" size="sm" color="primary" />}
      </View>
      <Text
        style={styles.pointText}
        onTextLayout={(event) => {
          const first = event.nativeEvent.lines[0];
          if (first) {
            setFirstLineHeight(first.height);
          }
        }}
      >
        {typeof point === "string" ? (
          point
        ) : (
          <>
            <Text style={styles.lead}>{point.lead}</Text>
            {` ${point.rest}`}
          </>
        )}
      </Text>
    </View>
  );
}
