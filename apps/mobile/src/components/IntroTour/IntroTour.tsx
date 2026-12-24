import { openAlwaysNames, setupTourAreas, straightInArea } from "@flump/api-contract";
import type { FeatureKey, SettingsSwitchKey, SetupPickKey, TourAreaKey } from "@flump/api-contract";
import { SECTION_SWITCH_COPY, tourAreaCopy, TOUR_COPY } from "@flump/copy/intro";
import { SETUP_PICK_LABELS, SETUP_QUESTION } from "@flump/copy/onboarding";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { useUkRules } from "../../country/ukRules";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useHardwareBack } from "../../device/useHardwareBack";
import { SETUP_PICK_TILE, TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
import { useScreenFocused } from "../../navigation/screenFocus";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useRoom } from "../../theme/useRoom";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { FlumpLogo } from "../FlumpLogo/FlumpLogo";
import { Icon } from "../Icon/Icon";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints, TickedPoints } from "../IntroPoints/IntroPoints";
import { OrbCluster, useShowsOrbs } from "../OrbCluster/OrbCluster";
import { Pressable } from "../Pressable/Pressable";
import { Screen } from "../Screen/Screen";
import type { ScreenHandle } from "../Screen/Screen";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles, hasRoomForOrbs, NARROW, tileRows, welcomeOrbs } from "./IntroTour.styles";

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
  /** Back from the welcome: leaves set-up. Left out, the welcome shows no way back. */
  onLeave?: () => void;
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
 * shared copy's. A new screen scrolls to the top and takes a screen reader to its heading. The
 * picture on each screen takes the height its words leave, so a tall phone has no empty band.
 */
export function IntroTour({
  features,
  offered,
  initialPicks = [],
  onFinish,
  onGoStraightTo,
  onLeave,
  saving = false,
  error = null,
  initialScreen = 0,
  edges,
}: IntroTourProps) {
  const ukRules = useUkRules();
  const theme = useTheme();
  const largeText = useLargeText();
  const showsOrbs = useShowsOrbs();
  const window = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [tickedAtStart] = useState(initialPicks);
  const [picks, setPicks] = useState<ReadonlyArray<SetupPickKey>>(initialPicks);
  const screens = tourScreens(offered, setupTourAreas(features, picks));
  const total = screens.length;
  const [stored, setIndex] = useState(Math.max(initialScreen, 0));
  const index = Math.min(stored, total - 1);
  const screenRef = useRef<ScreenHandle>(null);
  const headingRef = useRef<TextRef>(null);
  const [moved, setMoved] = useState(false);
  const screen = screens[index] ?? { kind: "welcome" };
  const isLast = index === total - 1;
  const step = index + 1;

  useEffect(() => {
    if (!moved) {
      return;
    }
    screenRef.current?.scrollToTop();
    focusScreenReader(headingRef.current);
  }, [index, moved]);

  const go = (next: number) => {
    setMoved(true);
    setIndex(next);
  };
  const back = useCallback(() => {
    if (!saving) {
      setMoved(true);
      setIndex(index - 1);
    }
  }, [index, saving]);
  const inFront = useScreenFocused();
  useHardwareBack(inFront && index > 0 ? back : null);
  const onBack = index > 0 ? back : onLeave;

  const finish = () => onFinish(picks, tickedAtStart);
  const straightIn = screen.kind === "question" ? straightInArea(picks) : null;
  const inColumn = largeText || window.width < NARROW;
  const rows = tileRows(offered);
  const roomy = showsOrbs && !inColumn && hasRoomForOrbs(window.height, rows.length);

  let nextLabel: string = TOUR_COPY.next;
  if (screen.kind === "welcome") {
    nextLabel = TOUR_COPY.welcome.begin;
  } else if (isLast) {
    nextLabel = TOUR_COPY.start;
  }

  const pickBox = (key: SetupPickKey, tile: boolean) => (
    <TickBox
      key={key}
      label={SETUP_PICK_LABELS[key]}
      stamp={SETUP_PICK_TILE[key]}
      tile={tile}
      checked={picks.includes(key)}
      disabled={saving}
      testID={`setup-pick-${key}`}
      onChange={(on) =>
        setPicks((now) => (on ? [...now, key] : now.filter((pick) => pick !== key)))
      }
    />
  );

  return (
    <Screen ref={screenRef} edges={edges} testID="intro-tour">
      <View style={styles.root}>
        <View style={styles.bar}>
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={TOUR_COPY.back}
              accessibilityState={{ disabled: saving }}
              disabled={saving}
              testID="intro-tour-bar-back"
              style={styles.barBack}
              onPress={onBack}
            >
              <Icon name="chevron-left" />
            </Pressable>
          ) : null}
          <View
            style={styles.dots}
            accessible
            accessibilityLabel={TOUR_COPY.stepOf(step, total)}
            testID="intro-tour-counter"
          >
            {screen.kind === "welcome"
              ? null
              : screens.map((item, i) => (
                  <View
                    key={item.kind === "area" ? item.area : item.kind}
                    style={[styles.dot, i === index ? styles.dotCurrent : null]}
                  />
                ))}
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
        {screen.kind === "welcome" ? (
          <>
            <OrbStage styles={styles} />
            <View style={styles.words}>
              <Text
                ref={headingRef}
                accessibilityRole="header"
                textStyle="pageTitle"
                // Android: no last word alone on a line.
                textBreakStrategy="balanced"
              >
                {TOUR_COPY.welcome.heading}
              </Text>
              <Text textStyle="heading.sm" color="secondary">
                {TOUR_COPY.welcome.tagline}
              </Text>
              <Text color="secondary">{TOUR_COPY.welcome.line}</Text>
              <TickedPoints points={TOUR_COPY.welcome.chips} quiet />
            </View>
          </>
        ) : null}
        {screen.kind === "area" ? (
          <>
            <IntroPicture key={screen.area} area={screen.area} fill testID="intro-tour-picture" />
            <IntroPoints
              quiet
              chip={{
                label: tourAreaCopy(screen.area, ukRules).area,
                tile: TOUR_AREA_VISUAL[screen.area].tile,
              }}
              heading={tourAreaCopy(screen.area, ukRules).heading}
              headingRef={headingRef}
              points={tourAreaCopy(screen.area, ukRules).points}
            />
          </>
        ) : null}
        {screen.kind === "question" ? (
          <>
            {roomy ? <OrbStage styles={styles} /> : null}
            <View style={styles.words}>
              <Text
                ref={headingRef}
                accessibilityRole="header"
                textStyle="pageTitle"
                // Android: no last word alone on a line.
                textBreakStrategy="balanced"
              >
                {SETUP_QUESTION.heading}
              </Text>
              <Text color="secondary">{SETUP_QUESTION.line}</Text>
            </View>
            <View
              style={[styles.picks, inColumn || roomy ? null : styles.picksFill]}
              testID="setup-question"
            >
              {inColumn
                ? offered.map((key) => pickBox(key, false))
                : rows.map((row) => (
                    <View
                      key={row[0]}
                      style={[styles.tileRow, roomy ? null : styles.tileRowFill]}
                      testID="setup-pick-row"
                    >
                      {row.map((key) => pickBox(key, true))}
                    </View>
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
              onPress={back}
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
    </Screen>
  );
}

/** The welcome's orbs in the height the words leave, or the logo where orbs are not drawn. */
function OrbStage({ styles }: { styles: ReturnType<typeof createStyles> }) {
  const showsOrbs = useShowsOrbs();
  const { ref, room, onLayout } = useRoom();
  if (!showsOrbs) {
    return (
      <View key="logo" style={styles.logo} testID="intro-tour-logo">
        <FlumpLogo size="lg" />
      </View>
    );
  }
  return (
    <View ref={ref} key="stage" style={styles.stage} onLayout={onLayout} testID="intro-tour-stage">
      {room ? <OrbCluster orbs={welcomeOrbs(room)} width={room.width} /> : null}
    </View>
  );
}
