import { formatPercent } from "@flump/format";
import { useEffect, useMemo, useRef } from "react";
import { AccessibilityInfo, View } from "react-native";
import { textStyle } from "../../theme/textStyle";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { formatPounds } from "../Money/Money";
import { fitScaleFrom } from "../Money/Money.styles";
import { Text } from "../Text/Text";
import { createStyles } from "./ToolOutcome.styles";

/**
 * A figure the engine worked out (pounds, whole unless the engine says to show pence, or a whole
 * percentage as web's `Num kind="percent" fractionDigits={0}`), or the engine's words in its place
 * ("No balance to repay").
 */
type ToolValue =
  | {
      readonly kind: "money";
      readonly amount: number;
      /** 2 shows pence, as web's `valueFormat={{ fractionDigits }}` (the pay rise tool). */
      readonly fractionDigits?: 0 | 2;
    }
  | { readonly kind: "percent"; readonly percent: number }
  | { readonly kind: "text"; readonly text: string };

export interface ToolFigure {
  readonly label: string;
  readonly value: ToolValue;
  /** One line under the value, as web's `KpiCard` subtext. */
  readonly caption?: string;
}

export interface ToolOutcomeProps {
  /** The one outcome. */
  headline: ToolFigure;
  /** At most two supporting figures (E16 P1, #703): the rest sits behind closed drawers. */
  supporting?: readonly [] | readonly [ToolFigure] | readonly [ToolFigure, ToolFigure];
  /**
   * The outcome in web's words, read out once the inputs have settled; never on arrival. Leave it
   * out when the outcome can move to another place on the page (the calculator's pinned outcome):
   * a move mounts it afresh, which would take the next change for an arrival, so the page reads it
   * with `useSettledAnnouncement` from a part that stays put.
   */
  announcement?: string;
  /** Defaults to "tool-outcome". */
  testID?: string;
}

/** Web's `LiveRegion` debounce on every calculator: the result is read once typing stops. */
export const SETTLE_MS = 1000;

/**
 * Reads `announcement` out once it has held for `SETTLE_MS`, as web's `LiveRegion`. Nothing is read
 * on arrival, only a change the person made. With `figures`, one a line, only a new figure is read.
 */
export function useSettledAnnouncement(announcement: string | undefined, figures?: string) {
  const first = useRef(announcement);
  const heard = useRef({ announcement, figures });
  useEffect(() => {
    const now = { announcement, figures };
    if (announcement === undefined) {
      heard.current = now;
      return;
    }
    if (announcement === first.current) {
      return;
    }
    const known = heard.current.figures?.split("\n");
    const nothingNew =
      figures !== undefined &&
      (announcement === heard.current.announcement ||
        figures.split("\n").every((figure) => known?.includes(figure)));
    if (nothingNew) {
      heard.current = now;
      return;
    }
    first.current = undefined;
    const timer = setTimeout(() => {
      heard.current = now;
      AccessibilityInfo.announceForAccessibility(announcement);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [announcement, figures]);
}

const shown = (value: ToolValue) =>
  value.kind === "money"
    ? formatPounds(value.amount, value.fractionDigits ?? 0)
    : value.kind === "percent"
      ? formatPercent(value.percent, { fractionDigits: 0 })
      : value.text;

/** How a screen reader hears it: a loss is "minus £6,200", as web reads it. */
const spoken = (value: ToolValue) =>
  value.kind === "money" ? shown(value).replace(/^-/, "minus ") : shown(value);

/**
 * A calculator's outcome (E12 S14), as web's plain outcome cards: one headline, up to two
 * supporting figures, each with its label and caption. It is an estimate from typed figures, not
 * a saved one, so it uses no `HeroFigure` or `KpiStrip`, no colour judges it and a minus sign is
 * in the default ink. The figures are passed in from the engine; this only lays them out.
 */
export function ToolOutcome({
  headline,
  supporting = [],
  announcement,
  testID = "tool-outcome",
}: ToolOutcomeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useSettledAnnouncement(announcement);
  return (
    <Card testID={testID}>
      <View style={styles.base}>
        <Figure figure={headline} headline testID={`${testID}-headline`} />
        {supporting.map((figure, i) => (
          <View key={figure.label} style={styles.supporting}>
            <Figure figure={figure} testID={`${testID}-supporting-${i}`} />
          </View>
        ))}
      </View>
    </Card>
  );
}

function Figure({
  figure,
  headline = false,
  testID,
}: {
  figure: ToolFigure;
  headline?: boolean;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const value = shown(figure.value);
  const heard = spoken(figure.value);
  const isFigure = figure.value.kind !== "text";
  const style = headline ? "heading.lg" : isFigure ? "heading.sm" : "body.md";
  return (
    <View
      accessible
      accessibilityLabel={[figure.label, heard, figure.caption].filter(Boolean).join(", ")}
      style={styles.figure}
      testID={testID}
    >
      <Text textStyle="label.md" color="secondary">
        {figure.label}
      </Text>
      <Text
        textStyle={style}
        tabular
        // A figure stays on one line and shrinks to fit, as `Money` draws one: at the largest text
        // it broke mid-number. The engine's words wrap.
        {...(isFigure
          ? {
              lineClamp: 1 as const,
              adjustsFontSizeToFit: true,
              minimumFontScale: fitScaleFrom(textStyle(style).fontSize),
            }
          : {})}
        testID={isFigure ? `${testID}-figure` : `${testID}-text`}
      >
        {value}
      </Text>
      {figure.caption ? (
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-caption`}>
          {figure.caption}
        </Text>
      ) : null}
    </View>
  );
}
