import type { SectionSwitchKey, TourAreaKey } from "@flump/api-contract";
import { APP_NAME } from "@flump/copy/brand";
import { tourAreaCopy, TOUR_COPY } from "@flump/copy/intro";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { Edge } from "react-native-safe-area-context";
import { useUkRules } from "../../country/ukRules";
import { focusScreenReader } from "../../device/focusScreenReader";
import type { SwitchChoices } from "../../features/intro/introProfile";
import { SECTION_SWITCH_TILE, TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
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
import { SectionSwitchList } from "../SectionSwitchList/SectionSwitchList";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { createStyles } from "./IntroTour.styles";

/** A screen of the tour: the welcome, one open area, or the section switches. */
type TourScreen =
  | { readonly kind: "welcome" }
  | { readonly kind: "area"; readonly area: TourAreaKey }
  | { readonly kind: "switches" };

/**
 * The screens shown (web's `tourScreens`): the welcome, one per open area in journey order, then
 * the switches while any switch is open. The counter counts these, so a closed area leaves no gap.
 */
export function tourScreens(
  areas: ReadonlyArray<TourAreaKey>,
  switches: ReadonlyArray<SectionSwitchKey>,
): Array<TourScreen> {
  return [
    { kind: "welcome" },
    ...areas.map((area) => ({ kind: "area", area }) as const),
    ...(switches.length > 0 ? [{ kind: "switches" } as const] : []),
  ];
}

export interface IntroTourProps {
  /** The tour areas open to this person (`openTourAreas`). */
  areas: ReadonlyArray<TourAreaKey>;
  /** The section switches open to this person (`openSectionSwitches`). */
  switches: ReadonlyArray<SectionSwitchKey>;
  /** "Skip the intro": saves the tour as seen, with every switch off. */
  onSkip: () => void;
  /** The last screen's start: saves the tour as seen with each offered switch on or off. */
  onStart: (choices: SwitchChoices) => void;
  /** While the save is on its way. */
  saving?: boolean;
  /** The save's failure, shown above the buttons. */
  error?: string | null;
  /** The screen to open on (the gallery and tests). */
  initialScreen?: number;
  edges?: ReadonlyArray<Edge>;
}

/**
 * The tour before set-up (web's `IntroTour`; Marc, 16 Dec 2026): a welcome, a screen for each open
 * area with an example and two points, then switches for the sections not everyone needs, all off
 * at first. Each screen but the last offers "Skip the intro". Every word is the shared contract's.
 * A new screen scrolls to the top and takes a screen reader to its heading.
 */
export function IntroTour({
  areas,
  switches,
  onSkip,
  onStart,
  saving = false,
  error = null,
  initialScreen = 0,
  edges,
}: IntroTourProps) {
  const ukRules = useUkRules();
  const theme = useTheme();
  const largeText = useLargeText();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const screens = tourScreens(areas, switches);
  const total = screens.length;
  const [index, setIndex] = useState(Math.min(Math.max(initialScreen, 0), total - 1));
  const [choices, setChoices] = useState<SwitchChoices>({});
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

  // Every offered switch is saved, on or off: off is the starting place.
  const start = () =>
    onStart(Object.fromEntries(switches.map((key) => [key, choices[key] === true])));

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
    nextLabel = TOUR_COPY.welcome.start;
  } else if (isLast) {
    nextLabel = TOUR_COPY.switches.start;
  }

  let picture;
  if (screen.kind === "area") {
    picture = <IntroPicture area={screen.area} testID="intro-tour-picture" />;
  } else if (screen.kind === "switches") {
    picture = (
      <IntroPicture
        tiles={switches.map((key) => SECTION_SWITCH_TILE[key])}
        testID="intro-tour-picture"
      />
    );
  } else {
    picture = (
      <View
        style={styles.logo}
        testID="intro-tour-picture"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <FlumpLogo size="lg" />
      </View>
    );
  }

  return (
    <Screen ref={screenRef} edges={edges} testID="intro-tour">
      <View style={styles.root}>
        <View style={styles.bar}>
          <View style={styles.brand}>
            <FlumpLogo size="sm" />
            <Text textStyle="label.md">{APP_NAME}</Text>
          </View>
          {isLast ? null : (
            <Button
              label={TOUR_COPY.skip}
              variant="link"
              size="sm"
              disabled={saving}
              testID="intro-tour-skip"
              onPress={onSkip}
            />
          )}
        </View>
        <Card style={styles.art}>{picture}</Card>
        <View style={styles.words}>
          {screen.kind === "welcome" ? (
            <>
              {counter}
              <Text ref={headingRef} accessibilityRole="header" textStyle="pageTitle" wholeWords>
                {TOUR_COPY.welcome.heading}
              </Text>
              <Text textStyle="heading.sm" color="secondary">
                {TOUR_COPY.welcome.tagline}
              </Text>
              <Text>{TOUR_COPY.welcome.line}</Text>
              <View style={styles.chips}>
                {[TOUR_COPY.areaCount(areas.length), ...TOUR_COPY.welcome.chips].map((chip) => (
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
          {screen.kind === "switches" ? (
            <>
              {counter}
              <Text ref={headingRef} accessibilityRole="header" textStyle="pageTitle" wholeWords>
                {TOUR_COPY.switches.heading}
              </Text>
              <Text color="secondary">{TOUR_COPY.switches.line}</Text>
              <Card>
                <SectionSwitchList
                  switches={switches}
                  disabled={saving}
                  isOn={(key) => choices[key] === true}
                  onChange={(key, on) => setChoices((now) => ({ ...now, [key]: on }))}
                  testID="intro-tour-switch"
                />
              </Card>
              <Text textStyle="body.sm" color="secondary">
                {TOUR_COPY.switches.note}
              </Text>
            </>
          ) : null}
          {error ? <InlineAlert message={error} testID="intro-tour-error" /> : null}
          <View style={styles.actions}>
            {index > 0 ? (
              <Button
                label={TOUR_COPY.back}
                variant="secondary"
                disabled={saving}
                testID="intro-tour-back"
                onPress={() => go(index - 1)}
              />
            ) : null}
            <Button
              label={nextLabel}
              style={styles.next}
              pending={isLast && saving}
              testID="intro-tour-next"
              onPress={isLast ? start : () => go(index + 1)}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}
