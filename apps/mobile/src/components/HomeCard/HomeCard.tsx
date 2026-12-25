import { HOME_CARD_NOT_SET } from "@flump/copy/homeCards";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import type { FigureWorking } from "@flump/finance-engine/accounts";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, View } from "react-native";
import type { LayoutRectangle } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { workingTip } from "../FigureWorking/FigureWorking";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { TONE_INK } from "../IconTile/IconTile.styles";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { useInfoTip } from "../InfoTip/InfoTip";
import { cornerRoom } from "../InfoTip/InfoTip.styles";
import { Money, spokenPounds } from "../Money/Money";
import { OrbCluster } from "../OrbCluster/OrbCluster";
import { cornerBubbles } from "../OrbCluster/pageBubbles";
import { Pressable } from "../Pressable/Pressable";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./HomeCard.styles";

const TILE = 40;

const keepsTouch = () => true;

/** Debt is never rose. */
const NOT_SET_BUBBLE: Partial<Record<IconTileTone, "violet">> = { apricot: "violet" };

export interface HomeCardProps {
  title: string;
  icon: IconName;
  tone: IconTileTone;
  label: string;
  figure: number | string | null;
  /** The figure is an amount already in words, so Hide amounts masks it. */
  figureIsAmount?: boolean;
  working?: FigureWorking | null;
  estimate?: { label: string; sentence: string };
  line: string;
  lineBadge?: string;
  link: { label: string; onPress: () => void };
  children?: ReactNode;
  testID: string;
}

export function HomeCard({
  title,
  icon,
  tone,
  label,
  figure,
  figureIsAmount = false,
  working = null,
  estimate,
  line,
  lineBadge,
  link,
  children,
  testID,
}: HomeCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const amountsHidden = useAmountsHidden();
  const [estimateOpen, setEstimateOpen] = useState(false);
  // Where a card with nothing set has room for its bubbles.
  const [cardBox, setCardBox] = useState<LayoutRectangle | null>(null);
  const [linkBox, setLinkBox] = useState<LayoutRectangle | null>(null);
  const masked = amountsHidden && (typeof figure === "number" || figureIsAmount);
  const tip = workingTip(figure === null || amountsHidden ? null : working);
  const explained = useInfoTip({
    ...(tip ?? { term: label, body: "" }),
    offered: tip !== null,
    corner: { pad: theme.spacing["6"], line: TILE / textScale },
    testID: `${testID}-working`,
  });
  const spokenFigure =
    figure === null
      ? HOME_CARD_NOT_SET
      : masked
        ? HIDE_AMOUNTS.spoken
        : typeof figure === "string"
          ? figure
          : spokenPounds(figure);
  const toggleEstimate = () => {
    setEstimateOpen(!estimateOpen);
    if (!estimateOpen && estimate) {
      AccessibilityInfo.announceForAccessibility(estimate.sentence);
    }
  };
  return (
    <Pressable
      accessible={false}
      focusable={false}
      style={({ pressed }) => [styles.press, pressedStyle(pressed, "ios")]}
      testID={`${testID}-press`}
      onPress={link.onPress}
    >
      <Card
        edge={TONE_INK[tone]}
        grain="figure"
        style={styles.card}
        testID={testID}
        onLayout={(event) => setCardBox(event.nativeEvent.layout)}
      >
        {figure === null && cardBox && linkBox ? (
          <View style={styles.corner} pointerEvents="none">
            <OrbCluster
              orbs={cornerBubbles(NOT_SET_BUBBLE[tone] ?? "rose", cardBox, linkBox)}
              width={cardBox.width}
              quiet
              testID={`${testID}-bubbles`}
            />
          </View>
        ) : null}
        <View style={[styles.header, { paddingRight: cornerRoom(theme, textScale, tip ? 1 : 0) }]}>
          <IconTile name={icon} tone={tone} growWithText={false} />
          <Text
            accessibilityRole="header"
            textStyle="heading.sm"
            color="secondary"
            style={styles.title}
          >
            {title}
          </Text>
        </View>
        <View style={styles.text}>
          <View
            accessible
            accessibilityLabel={`${label}, ${spokenFigure}`}
            style={styles.group}
            testID={`${testID}-group`}
          >
            <Text textStyle="label.md" color="muted">
              {label}
            </Text>
            {figure === null ? (
              <Text color="muted">{HOME_CARD_NOT_SET}</Text>
            ) : typeof figure === "string" ? (
              <Text
                textStyle="numeric.kpi"
                tabular
                wholeWords
                style={styles.figureWords}
                testID={`${testID}-figure`}
              >
                {masked ? HIDE_AMOUNTS.mask : figure}
              </Text>
            ) : (
              <Money value={figure} size="kpi" testID={`${testID}-figure`} />
            )}
          </View>
          {estimate && figure !== null ? (
            <Pressable
              accessibilityLabel={estimate.label}
              accessibilityState={{ expanded: estimateOpen }}
              quietState={estimateOpen}
              style={styles.note}
              testID={`${testID}-estimate`}
              onPress={toggleEstimate}
            >
              <StatusBadge label={estimate.label} />
            </Pressable>
          ) : null}
          {estimate && figure !== null && estimateOpen ? (
            <View onStartShouldSetResponder={keepsTouch}>
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-estimate-body`}>
                {estimate.sentence}
              </Text>
            </View>
          ) : null}
          {explained.panel ? (
            <View testID={`${testID}-reading`} onStartShouldSetResponder={keepsTouch}>
              {explained.panel}
            </View>
          ) : null}
          {line || lineBadge ? (
            <View style={styles.line}>
              {lineBadge ? <StatusBadge label={lineBadge} /> : null}
              <Text
                textStyle="body.sm"
                color={lineBadge ? "secondary" : "muted"}
                tabular={lineBadge !== undefined}
                style={styles.lineText}
                testID={`${testID}-line`}
              >
                {line}
              </Text>
            </View>
          ) : null}
        </View>
        {children ? <View style={styles.graph}>{children}</View> : null}
        <Button
          label={link.label}
          variant="link"
          size="sm"
          accessibilityRole="link"
          trailing={<Icon name="arrow-right" size="sm" color="accent" />}
          style={styles.link}
          testID={`${testID}-link`}
          onLayout={(event) => setLinkBox(event.nativeEvent.layout)}
          onPress={link.onPress}
        />
        {explained.row}
      </Card>
    </Pressable>
  );
}
