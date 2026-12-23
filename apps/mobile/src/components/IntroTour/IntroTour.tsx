import { openAlwaysNames, setupTourAreas, straightInArea } from "@flump/api-contract";
import type { FeatureKey, SettingsSwitchKey, SetupPickKey, TourAreaKey } from "@flump/api-contract";
import { APP_NAME } from "@flump/copy/brand";
import { SECTION_SWITCH_COPY, tourAreaCopy, TOUR_COPY } from "@flump/copy/intro";
import { SETUP_PICK_LABELS, SETUP_QUESTION } from "@flump/copy/onboarding";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { useUkRules } from "../../country/ukRules";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SETUP_PICK_TILE, TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { FlumpLogo } from "../FlumpLogo/FlumpLogo";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { Screen } from "../Screen/Screen";
import type { ScreenHandle } from "../Screen/Screen";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./IntroTour.styles";

/** A screen of the tour: the welcome, the question, or one area. */
type TourScreen =
  | { readonly kind: "welcome" | "question" }
  | { readonly kind: "area"; readonly area: TourAreaKey };

/**
 * The screens shown (web's `tourScreens`): the welcome, the question while it has an answer to
 * offer, then a short look at Budget and the areas picked. The counter counts these.
 */
export function tourScreens(
  offered: ReadonlyArray<SetupPickKey>,
  areas: ReadonlyArray<TourAreaKey>,
): Array<TourScreen> {
  return [
    { kind: "welcome" },
    ...(offered.length > 0 ? [{ kind: "question" } as const] : []),
    ...areas.map((area) => ({ kind: "area", area }) as const),
  ];
}

export interface IntroTourProps {
  /** The areas open to this person, null while they are not known. */
  features: ReadonlyArray<FeatureKey> | null;
  /** The answers offered to this person (`openSetupPicks`). */
  offered: ReadonlyArray<SetupPickKey>;
  /** The answers ticked to start with (`startingPicks`). */
  initialPicks?: ReadonlyArray<SetupPickKey>;
  /** Skip, or the last screen's start: saves what is picked, then opens the figures. */
  onFinish: (
    picks: ReadonlyArray<SetupPickKey>,
    tickedAtStart: ReadonlyArray<SetupPickKey>,
  ) => void;
  /** Saves what is picked, then opens that area with no figures typed. */
  onGoStraightTo: (
    area: SettingsSwitchKey,
    picks: ReadonlyArray<SetupPickKey>,
    tickedAtStart: ReadonlyArray<SetupPickKey>,
  ) => void;
  /** While the save is on its way. */
  saving?: boolean;
  /** The save's failure, shown above the buttons. */
  error?: string | null;
  /** The screen to open on (the gallery and tests). */
  initialScreen?: number;
  edges?: ReadonlyArray<Edge>;
}

/**
 * The start of set-up (web's `IntroTour`; Marc, 16 and 22 Dec 2026): a welcome, the one question
 * about what Flump should help with, then one to three area screens with an example and two points.
 * Someone here only for an area that needs no figures can go straight to it. Every word is the
 * shared copy's. A new screen scrolls to the top and takes a screen reader to its heading.
 */
export function IntroTour({
  features,
  offered,
  initialPicks = [],
  onFinish,
  onGoStraightTo,
  saving = false,
  error = null,
  initialScreen = 0,
  edges,
}: IntroTourProps) {
  const ukRules = useUkRules();
  const theme = useTheme();
  const largeText = useLargeText();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [tickedAtStart] = useState(initialPicks);
  const [picks, setPicks] = useState<ReadonlyArray<SetupPickKey>>(initialPicks);
  const screens = tourScreens(offered, setupTourAreas(features, picks));
  const total = screens.length;
  const [stored, setIndex] = useState(Math.max(initialScreen, 0));
  const index = Math.min(stored, total - 1);
  const screenRef = useRef<ScreenHandle>(null);
  const headingRef = useRef<TextRef>(null);
  const moved = useRef(false);
  const screen = screens[index] ?? { kind: "welcome" };
  const isLast = index === total - 1;
  const step = index + 1;

  useEffect(() => {
    if (!moved.current) {
      return;
    }
    screenRef.current?.scrollToTop();
    focusScreenReader(headingRef.current);
  }, [index]);

  const go = (next: number) => {
    moved.current = true;
    setIndex(next);
  };

  const finish = () => onFinish(picks, tickedAtStart);
  const straightIn = screen.kind === "question" ? straightInArea(picks) : null;

  const counter = (
    <View
      style={styles.counter}
      accessible
      accessibilityLabel={TOUR_COPY.stepOf(step, total)}
      testID="intro-tour-counter"
    >
      <View style={styles.dots}>
        {screens.map((item, i) => (
          <View
            key={item.kind === "area" ? item.area : item.kind}
            style={[styles.dot, i === index ? styles.dotCurrent : null]}
          />
        ))}
      </View>
      <Text textStyle="label.sm" color="secondary" tabular>
        {`${step} of ${total}`}
      </Text>
    </View>
  );

  let nextLabel: string = TOUR_COPY.next;
  if (screen.kind === "welcome") {
    nextLabel = TOUR_COPY.welcome.begin;
  } else if (isLast) {
    nextLabel = TOUR_COPY.start;
  }

  const picture =
    screen.kind === "area" ? (
      <IntroPicture area={screen.area} testID="intro-tour-picture" />
    ) : (
      <View
        style={styles.logo}
        testID="intro-tour-picture"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <FlumpLogo size="lg" />
      </View>
    );

  return (
    <Screen ref={screenRef} edges={edges} testID="intro-tour">
      <View style={styles.root}>
        <View style={styles.bar}>
          <View style={styles.brand}>
            <FlumpLogo size="sm" />
            <Text textStyle="label.md">{APP_NAME}</Text>
          </View>
          {isLast && screen.kind !== "question" ? null : (
            <Button
              label={SETUP_QUESTION.skip}
              variant="link"
              size="sm"
              disabled={saving}
              testID="intro-tour-skip"
              onPress={finish}
            />
          )}
        </View>
        {screen.kind === "question" ? null : <Card style={styles.art}>{picture}</Card>}
        <View style={styles.words}>
          {screen.kind === "welcome" ? (
            <>
              {counter}
              <Text ref={headingRef} accessibilityRole="header" textStyle="pageTitle">
                {TOUR_COPY.welcome.heading}
              </Text>
              <Text textStyle="heading.sm" color="secondary">
                {TOUR_COPY.welcome.tagline}
              </Text>
              <Text>{TOUR_COPY.welcome.line}</Text>
              <View style={styles.chips}>
                {TOUR_COPY.welcome.chips.map((chip) => (
                  <View
                    key={chip}
                    style={largeText ? [styles.chip, styles.chipLarge] : styles.chip}
                    testID="intro-tour-chip"
                  >
                    <Text textStyle="label.md">{chip}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
          {screen.kind === "area" ? (
            <IntroPoints
              before={counter}
              chip={{
                label: tourAreaCopy(screen.area, ukRules).area,
                tile: TOUR_AREA_VISUAL[screen.area].tile,
              }}
              heading={tourAreaCopy(screen.area, ukRules).heading}
              headingRef={headingRef}
              points={tourAreaCopy(screen.area, ukRules).points}
            />
          ) : null}
          {screen.kind === "question" ? (
            <>
              {counter}
              <Text ref={headingRef} accessibilityRole="header" textStyle="pageTitle">
                {SETUP_QUESTION.heading}
              </Text>
              <Text color="secondary">{SETUP_QUESTION.line}</Text>
              <View style={styles.picks} testID="setup-question">
                {offered.map((key) => (
                  <TickBox
                    key={key}
                    label={SETUP_PICK_LABELS[key]}
                    stamp={SETUP_PICK_TILE[key]}
                    checked={picks.includes(key)}
                    disabled={saving}
                    testID={`setup-pick-${key}`}
                    onChange={(on) =>
                      setPicks((now) => (on ? [...now, key] : now.filter((pick) => pick !== key)))
                    }
                  />
                ))}
              </View>
              <Text textStyle="body.sm" color="secondary">
                {SETUP_QUESTION.always(openAlwaysNames(features))}
              </Text>
            </>
          ) : null}
          {error ? <InlineAlert message={error} testID="intro-tour-error" /> : null}
          <View style={[styles.actions, straightIn ? styles.actionsStacked : null]}>
            {straightIn ? (
              <Button
                label={SETUP_QUESTION.goStraightTo(SECTION_SWITCH_COPY[straightIn].label)}
                pending={saving}
                testID="setup-straight-in"
                onPress={() => onGoStraightTo(straightIn, picks, tickedAtStart)}
              />
            ) : index > 0 ? (
              <Button
                label={TOUR_COPY.back}
                variant="secondary"
                disabled={saving}
                testID="intro-tour-back"
                onPress={() => go(index - 1)}
              />
            ) : null}
            <Button
              label={straightIn ? SETUP_QUESTION.figuresFirst : nextLabel}
              variant={straightIn ? "secondary" : "primary"}
              style={straightIn ? undefined : styles.next}
              disabled={straightIn !== null && saving}
              pending={isLast && !straightIn && saving}
              testID="intro-tour-next"
              onPress={isLast ? finish : () => go(index + 1)}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}
