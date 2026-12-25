import { UNVERIFIED_LEAD } from "@flump/copy/calculators";
import { HOME_EXTRA_CARD } from "@flump/copy/homeExtraCards";
import { HOME_LINE_BADGE } from "@flump/copy/homeLines";
import { HERO } from "@flump/copy/selfAssessment";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { EXTRA_CARD_LOOK } from "../../features/home/homeCardLooks";
import type { HomeExtraCardView } from "../../features/home/useHomeExtraCards";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { HomeCard } from "../HomeCard/HomeCard";
import { HomeLineGraph } from "../HomeLineGraph/HomeLineGraph";
import { TONE_INK } from "../IconTile/IconTile.styles";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Text } from "../Text/Text";
import {
  BAR_HEIGHT,
  createStyles,
  LEAST_BAR,
  MONTHS_HEIGHT,
  REST_OPACITY,
} from "./HomeExtraCard.styles";

export interface HomeExtraCardProps {
  view: HomeExtraCardView;
  onOpen: () => void;
}

/** Violet and rose stay on the card's edge and icon, so those cards draw in mint (MC1), as on web. */
const DRAWN_IN: Partial<Record<IconTileTone, IconTileTone>> = { rose: "teal", violet: "teal" };

/** Their figure is a date or a length of time, which Hide amounts leaves readable. */
export const NO_AMOUNTS: ReadonlySet<HomeExtraCardView["card"]> = new Set([
  "nextDates",
  "breathingRoom",
]);

type Drawing = NonNullable<HomeExtraCardView["drawing"]>;

/** How far along something is. The figure and the line already say it, so it is not read out. */
function Progress({ value, ink }: { value: number; ink: string }) {
  return (
    <View {...SAID_BY_CHART} testID="home-extra-card-progress">
      <Svg width="100%" height={BAR_HEIGHT}>
        <Rect
          width="100%"
          height={BAR_HEIGHT}
          rx={BAR_HEIGHT / 2}
          fill={ink}
          fillOpacity={REST_OPACITY.bar}
        />
        <Rect width={`${value * 100}%`} height={BAR_HEIGHT} rx={BAR_HEIGHT / 2} fill={ink} />
      </Svg>
    </View>
  );
}

function Months({
  drawing: { bars, marked, summary },
  ink,
}: {
  drawing: Extract<Drawing, { kind: "months" }>;
  ink: string;
}) {
  const [width, setWidth] = useState(0);
  const step = width / bars.length;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      testID="home-extra-card-months"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <Svg width={width} height={MONTHS_HEIGHT}>
        {bars.map((bar, i) => {
          const height = Math.max(LEAST_BAR, bar * MONTHS_HEIGHT);
          return (
            <Rect
              // A month is its place: there are always twelve.
              key={i}
              x={step * (i + 0.1)}
              y={MONTHS_HEIGHT - height}
              width={step * 0.8}
              height={height}
              rx={2}
              fill={ink}
              fillOpacity={i === marked ? 1 : REST_OPACITY.month}
            />
          );
        })}
      </Svg>
    </View>
  );
}

/** A card the person added to Home, drawn as the section cards are (web's `ExtraCard`). */
export function HomeExtraCard({ view, onOpen }: HomeExtraCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { item, card, title, label, figure, line, drawing, badge, link } = view;
  const hidden = useAmountsHidden() && !NO_AMOUNTS.has(card);
  const { icon, tone } = EXTRA_CARD_LOOK[card];
  const drawnIn = DRAWN_IN[tone] ?? tone;
  const ink = theme.colors[TONE_INK[drawnIn]];
  const rows = hidden ? [] : view.rows;
  const testID = `home-card-${item.replace(":", "-")}`;
  const picture = hidden ? null : drawing;
  return (
    <HomeCard
      title={title}
      icon={icon}
      tone={tone}
      label={label}
      figure={figure}
      figureIsAmount={!NO_AMOUNTS.has(card)}
      estimate={
        badge === "unverified"
          ? { label: HERO.estimateLabel, sentence: UNVERIFIED_LEAD }
          : undefined
      }
      // The words name amounts too, so the card then only says what it is about.
      line={hidden ? (card === "account" ? "" : HOME_EXTRA_CARD[card].description) : line}
      lineBadge={badge === "estimate" ? HOME_LINE_BADGE : undefined}
      link={{ label: link.label, onPress: onOpen }}
      testID={testID}
    >
      {picture || rows.length > 0 ? (
        <View style={styles.base}>
          {picture?.kind === "progress" ? <Progress value={picture.value} ink={ink} /> : null}
          {picture?.kind === "months" ? <Months drawing={picture} ink={ink} /> : null}
          {picture?.kind === "line" ? (
            <HomeLineGraph
              line={{
                recorded: picture.points.map((y, i) => ({
                  month: "",
                  value: 0,
                  x: i / (picture.points.length - 1),
                  y,
                })),
                estimate: null,
                checkedIn: true,
              }}
              words={{
                summary: picture.summary,
                axis: { start: picture.months.first, now: picture.months.last, end: null },
                ends: picture.amounts,
              }}
              tone={drawnIn}
              testID={`${testID}-graph`}
            />
          ) : null}
          {rows.length > 0 ? (
            <View style={styles.rows}>
              {rows.map((row, i) => (
                <View
                  key={`${i}${row.label}`}
                  accessible
                  accessibilityLabel={`${row.label}, ${row.value}`}
                  style={styles.row}
                >
                  <Text textStyle="body.sm" color="secondary" style={styles.rowWords}>
                    {row.label}
                  </Text>
                  <Text textStyle="body.sm" tabular>
                    {row.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </HomeCard>
  );
}
