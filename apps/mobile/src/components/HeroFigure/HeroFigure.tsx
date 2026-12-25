import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { figureWorkingButtonLabel } from "@flump/finance-engine/accounts";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine/accounts";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { FigureWorking, workingTip } from "../FigureWorking/FigureWorking";
import { GrainLayer } from "../GrainLayer/GrainLayer";
import { Icon } from "../Icon/Icon";
import { useInfoTip } from "../InfoTip/InfoTip";
import { cornerRoom, cornerTrigger } from "../InfoTip/InfoTip.styles";
import { Money, spokenPounds } from "../Money/Money";
import { fitScale } from "../Money/Money.styles";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import {
  asideBeside,
  asideClearance,
  CHANGE_ICON,
  createStyles,
  skeletonHeights,
} from "./HeroFigure.styles";

/** One change under the figure, already in words (web's `KpiDelta`). */
export interface HeroChange {
  direction: "up" | "down" | "flat";
  /** "£320 since October", with no sign: the arrow carries the direction. */
  text: string;
  /** What a screen reader hears in the summary: "up £320 since October". */
  spoken: string;
}

/** The one action shown with the empty prompt, or a link in the hero's foot. */
interface HeroAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

interface HeroCornerAction {
  label: string;
  icon: IconName;
  onPress: () => void;
  testID?: string;
}

/** For words a neighbour already reads out. */
const HIDDEN_FROM_READER = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

export interface HeroFigureProps {
  /** What the figure is ("Net worth"). */
  label: string;
  /** Pounds. `null` shows "Not set", never £0. Ignored when `text` is given. */
  value: number | null;
  /**
   * A figure already in words, shown and read in place of pounds: the engine's rounded estimate
   * ("~£24,600"), as web's hero takes a string value (S21).
   */
  text?: string;
  /** One short line of context under the figure ("Recorded in October"). Not with `change`. */
  caption?: string | null;
  /** One change under the figure, an arrow and its words in the figure's own colour. */
  change?: HeroChange | null;
  /**
   * The figure's change, smaller and beside it, or under it where both do not fit. For a screen about
   * how the figure moves (Net worth history). Its words name the month it is since.
   */
  changeBeside?: HeroChange | null;
  /** With an unknown value: one sentence naming what to add ("Add an account to see..."). */
  emptyPrompt?: string;
  /** With an unknown value: the one way to add it. */
  emptyAction?: HeroAction;
  /** Waiting for the figure: blocks the size of the hero, so the figure replaces them in place. */
  loading?: boolean;
  /** Read out in place of the blocks while loading. Defaults to the label. */
  loadingLabel?: string;
  /** While loading: the height of what `children` will draw (the trend bars), kept as one block. */
  loadingSlotHeight?: number;
  /** While loading: the slot stands for an `aside`, so it is drawn where the aside will be. */
  loadingSlotAside?: boolean;
  /** The figure is a change: "+£2,575", read "plus £2,575" (web's `signDisplay: "always"`). */
  signed?: boolean;
  /** With no figure, the words in its place; defaults to "Not set" (web's `notSetLabel`). */
  notSetLabel?: string;
  /** Drawn under the figure and its change (the trend bars), with its own text alternative. */
  children?: ReactNode;
  /**
   * One small drawing beside the figure, as web's hero `aside` (Home's trend bars): at the end of
   * the hero on a wide page (tablet plan, piece 3) with room for both at this text size, otherwise
   * where `children` go, under the figure. It carries its own text alternative and is read after
   * the figure. Not drawn while the figure is unknown, as on web.
   */
  aside?: ReactNode;
  /**
   * The engine's working for a known figure (W5, G15): a softly tinted "i" in the hero's top right corner that
   * opens "How this is worked out" in place. Left out while the figure is unknown.
   */
  working?: FigureWorkingModel | null;
  /**
   * The working for a figure named in the caption (Budget's safe to spend, W5): its button straight
   * after `captionLabel`, the figure's name, or beside the whole caption without one. Both then sit
   * under the figure's item and are still read as part of it. With `changeBeside` it is that
   * change's working, under the caption and named for the change.
   */
  captionWorking?: FigureWorkingModel | null;
  /** The name of the caption's figure ("Safe to spend"), on its own line over the caption. */
  captionLabel?: string;
  /**
   * Marks a known figure as an estimate, inside the hero, as web's `estimateLabel` ("Unverified
   * estimate"): only on a screen whose answer is one (take-home pay, an estimated tax bill). Saved
   * figures never carry it. Read after the label; not drawn while the figure is unknown or loading.
   */
  estimateLabel?: string;
  /**
   * Plain-English explanation behind an `InfoTip` in the corner, as web's hero `explain` and
   * `KpiStrip`'s (S21 ruling 3). The working, when there is one, takes its place. Only with a figure.
   * Its "i" is on the small stamp, as a working's is, so every hero's button looks the same.
   */
  explain?: string;
  /**
   * A short state line under the figure that names no amount ("Not sent yet" while a change to
   * what the figure is worked out from waits on this phone). Read with the figure, and shown where
   * amounts are hidden too.
   */
  status?: string | null;
  cornerAction?: HeroCornerAction;
  /** The pages the figure leads to, as links in the hero's foot under a thin rule. */
  links?: ReadonlyArray<HeroAction>;
  testID?: string;
}

/**
 * The one headline figure on a screen, as web's `HeroFigure`: a label, the figure in whole pounds,
 * and one change or one caption, read out as one item ("Net worth, £52,100, up £320 since
 * October"). A negative figure and a fall keep the hero's own ink, never a warning colour.
 *
 * A known figure sits on the hero card (W1 spec 2.3): `surface.hero` with its edge, 24 point
 * corners, the `heroGlow` shadow and the figure grain, the figure in `text.heroFigure`, the
 * same ink as its words. With no figure it is the ordinary figure card with "Not set", a
 * prompt and one action, never the hero; while loading, still blocks on that card.
 *
 * Where amounts are hidden (E12 S18) a known figure is the mask, read "Hidden", with no change line
 * or arrow, no caption (which can name a figure) and no working (which opens the figures).
 */
export function HeroFigure({
  label,
  value,
  text,
  caption,
  change,
  changeBeside,
  emptyPrompt,
  emptyAction,
  loading = false,
  loadingLabel,
  loadingSlotHeight,
  loadingSlotAside = false,
  signed = false,
  notSetLabel,
  children,
  aside,
  working,
  captionWorking,
  captionLabel,
  estimateLabel,
  explain,
  status,
  cornerAction,
  links = [],
  testID,
}: HeroFigureProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const largeText = useLargeText();
  const textScale = useTextScale();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  const beside = asideBeside(theme, usePageLayout(), fontScale);
  const statusTestID = testID ? `${testID}-status` : undefined;

  // "Not set" is no headline: an unknown figure takes the ordinary card, as on web.
  const known = value !== null || text !== undefined;
  // Hidden: the mask in place of the figure, and nothing beside it that carries an amount.
  const masked = amountsHidden && known;
  const workingShown = workingTip(known && !masked && !loading && working ? working : null);
  // The working, when there is one, replaces the free-text explanation (G15), as on a KPI card.
  const cornerPlace = {
    pad: theme.spacing["5"],
    line: theme.textStyles["label.md"].lineHeight,
  };
  const action = known && !loading ? cornerAction : undefined;
  const tip =
    workingShown ??
    (known && !loading && !working && explain ? { term: label, body: explain } : null);
  const tipTestID = testID ? `${testID}-${workingShown ? "working" : "explain"}` : undefined;
  // In two parts, so its panel opens under the figure and never moves the figure being read.
  const explained = useInfoTip({
    ...(tip ?? { term: label, body: "" }),
    offered: tip !== null,
    stamp: "hero",
    corner: cornerPlace,
    testID: tipTestID,
  });

  if (loading) {
    const heights = skeletonHeights(theme, fontScale);
    // Keyed apart from the loaded hero, so the loaded one is a new view: Android kept the busy
    // state on the reused view and read the loaded figure out as "busy" (device check, S6).
    const blocks = (
      <View
        accessible
        accessibilityLabel={loadingLabel ?? label}
        accessibilityState={{ busy: true }}
        style={styles.group}
      >
        {(["label", "figure", "line"] as const).map((part) => (
          <View
            key={part}
            testID={`${testID ?? "hero"}-skeleton-${part}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.block, styles[`${part}Block`], { height: heights[part] }]}
          />
        ))}
      </View>
    );
    const slot = loadingSlotHeight ? (
      <View
        testID={`${testID ?? "hero"}-skeleton-slot`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.block, styles.slotBlock, { height: loadingSlotHeight }]}
      />
    ) : null;
    // The aside's room is in the loaded hero's three boxes whichever way they lie, so a turn while
    // loading restyles them in place, as the loaded hero does.
    return (
      <Card key="loading" testID={testID} style={styles.plain}>
        {slot && loadingSlotAside ? (
          <View
            style={beside ? styles.body : styles.bodyUnder}
            testID={`${testID ?? "hero"}-skeleton-body`}
          >
            <View style={beside ? styles.content : styles.contentUnder}>{blocks}</View>
            <View
              style={beside ? [styles.aside, asideClearance(theme, textScale)] : styles.asideUnder}
              testID={`${testID ?? "hero"}-skeleton-aside`}
            >
              {slot}
            </View>
          </View>
        ) : (
          <>
            {blocks}
            {slot}
          </>
        )}
      </Card>
    );
  }

  // With no figure the action must stay its own control, so the block is not one item.
  if (value === null && text === undefined && (emptyPrompt || emptyAction)) {
    return (
      <Card testID={testID} style={styles.plain}>
        <Text textStyle="label.md" color="onCardSecondary">
          {label}
        </Text>
        {notSetLabel ? (
          <Text textStyle="heading.lg" color="secondary">
            {notSetLabel}
          </Text>
        ) : (
          <Money value={null} size="lg" color="secondary" />
        )}
        {emptyPrompt ? <Text color="onCardSecondary">{emptyPrompt}</Text> : null}
        {status ? (
          <Text textStyle="body.sm" color="onCardSecondary" testID={statusTestID}>
            {status}
          </Text>
        ) : null}
        {emptyAction ? (
          <Button
            label={emptyAction.label}
            variant="link"
            accessibilityRole="link"
            testID={emptyAction.testID}
            onPress={emptyAction.onPress}
          />
        ) : null}
      </Card>
    );
  }

  const shownChange = masked ? null : change;
  const shownBeside = masked || !known ? null : changeBeside;
  const shownCaption = masked ? null : caption;
  const shownCaptionLabel = shownCaption && !shownChange ? captionLabel : undefined;
  const line = shownChange
    ? shownChange.spoken
    : [shownCaptionLabel, shownCaption].filter(Boolean).join(", ") || null;
  const shownEstimate = known && estimateLabel ? estimateLabel : null;
  const spokenFigure = masked ? HIDE_AMOUNTS.spoken : (text ?? spokenPounds(value, signed));
  const spoken = [label, shownEstimate, spokenFigure, shownBeside?.spoken, line, status]
    .filter(Boolean)
    .join(", ");
  const shownCaptionWorking =
    known && (shownCaption || shownBeside) && !shownChange && captionWorking
      ? captionWorking
      : null;
  const figure =
    text !== undefined ? (
      // One line, shrinking where it cannot fit, as `Money` draws a figure.
      <Text
        textStyle="numeric.hero"
        color="heroFigure"
        tabular
        lineClamp={1}
        adjustsFontSizeToFit
        minimumFontScale={fitScale("hero", theme)}
        testID={testID ? `${testID}-figure` : undefined}
      >
        {masked ? HIDE_AMOUNTS.mask : text}
      </Text>
    ) : (
      <Money
        value={value}
        size={known ? "hero" : "lg"}
        signed={signed}
        color={known ? "heroFigure" : "secondary"}
        testID={testID ? `${testID}-figure` : undefined}
      />
    );
  const content = (
    <>
      {/* Busy is cleared outright as well: a screen reader never hears a loaded figure as busy. */}
      <View
        accessible
        accessibilityLabel={spoken}
        accessibilityState={{ busy: false }}
        style={styles.group}
        testID={testID ? `${testID}-group` : undefined}
      >
        <Text
          textStyle="label.md"
          color={known ? "onHero" : "onCardSecondary"}
          style={{
            paddingRight: cornerRoom(
              theme,
              textScale,
              Number(tip !== null) + Number(Boolean(action)),
            ),
          }}
        >
          {label}
        </Text>
        {shownEstimate ? (
          <View
            style={largeText ? [styles.estimate, styles.estimateLarge] : styles.estimate}
            testID={testID ? `${testID}-estimate` : undefined}
          >
            <Text textStyle="label.sm" color="onHero">
              {shownEstimate}
            </Text>
          </View>
        ) : null}
        {shownBeside ? (
          <View style={styles.figureRow}>
            {figure}
            <View style={styles.change} testID={testID ? `${testID}-change-beside` : undefined}>
              <Icon name={CHANGE_ICON[shownBeside.direction]} size="md" color="onHero" />
              <Text textStyle="numeric.lg" tabular color="onHero" style={styles.changeText}>
                {shownBeside.text}
              </Text>
            </View>
          </View>
        ) : (
          figure
        )}
        {shownChange ? (
          <View style={styles.change} testID={testID ? `${testID}-change` : undefined}>
            <Icon
              name={CHANGE_ICON[shownChange.direction]}
              size="sm"
              color={known ? "onHero" : "primary"}
            />
            <Text
              textStyle="body.sm"
              tabular
              color={known ? "onHero" : "primary"}
              style={styles.changeText}
            >
              {shownChange.text}
            </Text>
          </View>
        ) : shownCaption && (!shownCaptionWorking || shownBeside) ? (
          <>
            {shownCaptionLabel ? (
              <Text textStyle="label.md" color={known ? "onHero" : "onCardSecondary"}>
                {shownCaptionLabel}
              </Text>
            ) : null}
            <Text textStyle="body.sm" color={known ? "onHero" : "onCardSecondary"}>
              {shownCaption}
            </Text>
          </>
        ) : null}
        {status && !shownCaptionWorking ? (
          <Text
            textStyle="body.sm"
            color={known ? "onHero" : "onCardSecondary"}
            testID={statusTestID}
          >
            {status}
          </Text>
        ) : null}
      </View>
      {/* Under the figure, so opening it never moves the figure being read. */}
      {explained.panel}
      {shownCaptionWorking ? (
        <FigureWorking
          working={shownCaptionWorking}
          stamp="hero"
          fill={!shownCaptionLabel}
          reachBack={false}
          testID={testID ? `${testID}-caption-working` : undefined}
        >
          <Text
            textStyle={shownCaptionLabel ? "label.md" : "body.sm"}
            color="onHero"
            {...HIDDEN_FROM_READER}
          >
            {shownBeside
              ? figureWorkingButtonLabel(shownCaptionWorking.figureLabel)
              : (shownCaptionLabel ?? shownCaption)}
          </Text>
        </FigureWorking>
      ) : null}
      {shownCaptionWorking && shownCaptionLabel ? (
        <Text textStyle="body.sm" color="onHero" {...HIDDEN_FROM_READER}>
          {shownCaption}
        </Text>
      ) : null}
      {/* After the caption's working, so the lines keep their order; read with the figure. */}
      {status && shownCaptionWorking ? (
        <Text textStyle="body.sm" color="onHero" testID={statusTestID} {...HIDDEN_FROM_READER}>
          {status}
        </Text>
      ) : null}
      {children}
    </>
  );
  // With no aside the figure has the whole width, in the boxes' under styles.
  const side = beside && known && Boolean(aside);
  const foot =
    links.length > 0 ? (
      <View>
        <View style={styles.footRule} testID={testID ? `${testID}-foot-rule` : undefined} />
        <View
          style={beside ? styles.links : [styles.links, styles.linksApart]}
          testID={testID ? `${testID}-links` : undefined}
        >
          {links.map((link) => (
            <Pressable
              key={link.label}
              accessibilityRole="link"
              accessibilityLabel={link.label}
              android_ripple={{ color: theme.colors["surface.subtle"] }}
              style={({ pressed }) => [styles.link, pressedStyle(pressed, Platform.OS)]}
              testID={link.testID}
              onPress={link.onPress}
            >
              <Text textStyle="label.md" color="onHero" wholeWords style={styles.linkWords}>
                {link.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    ) : null;
  if (!known) {
    return (
      <Card key="loaded" testID={testID} style={styles.plain}>
        {content}
        {foot}
      </Card>
    );
  }
  return (
    <View key="loaded" style={styles.hero} testID={testID}>
      <View
        testID={testID ? `${testID}-grain-clip` : undefined}
        style={styles.grainClip}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <GrainLayer strength="figure" testID={testID ? `${testID}-grain` : undefined} />
      </View>
      {/* One tree on every width: beside the figure or under it (a phone, or large text, where the
          aside goes after the children and is read after them), only the boxes' styles change. So
          crossing the beside rule keeps an open working and the aside's own state (a tapped bar). */}
      <View
        style={side ? styles.body : styles.bodyUnder}
        testID={testID ? `${testID}-body` : undefined}
      >
        <View
          style={side ? styles.content : styles.contentUnder}
          testID={testID ? `${testID}-content` : undefined}
        >
          {content}
        </View>
        {aside ? (
          <View
            style={side ? [styles.aside, asideClearance(theme, textScale)] : styles.asideUnder}
            testID={testID ? `${testID}-aside` : undefined}
          >
            {aside}
          </View>
        ) : null}
      </View>
      {foot}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          android_ripple={{ color: theme.colors["surface.subtle"] }}
          style={({ pressed }) => [
            styles.cornerAction,
            cornerTrigger(theme, textScale, cornerPlace, tip ? 1 : 0),
            pressedStyle(pressed, Platform.OS),
          ]}
          testID={action.testID}
          onPress={action.onPress}
        >
          <Icon name={action.icon} size="sm" color="onHero" />
        </Pressable>
      ) : null}
      {explained.row}
    </View>
  );
}
