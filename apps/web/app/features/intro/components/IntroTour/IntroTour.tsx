import { tourAreaCopy, TOUR_COPY } from "@flump/api-contract";
import type { SectionSwitchKey, TourAreaKey } from "@flump/api-contract";
import { Button, Card, FlumpLogo, InlineAlert, VisuallyHidden } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { useUkRules } from "~/hooks/useUkRules";
import { SECTION_SWITCH_TILE, TOUR_AREA_VISUAL } from "../../introVisuals";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { SectionSwitchList } from "../SectionSwitchList/SectionSwitchList";
import { introTourRecipe } from "./IntroTour.styles";

/** A screen of the tour: the welcome, one open area, or the section switches. */
export type TourScreen =
  | { readonly kind: "welcome" }
  | { readonly kind: "area"; readonly area: TourAreaKey }
  | { readonly kind: "switches" };

/**
 * The screens shown: the welcome, one per open area in journey order, then the switches while any
 * switch is open. The counter counts these, so a closed area never leaves a gap.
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

export type SwitchChoices = Partial<Record<SectionSwitchKey, boolean>>;

export interface IntroTourProps {
  /** The tour areas open to this person (`openTourAreas`). */
  areas: ReadonlyArray<TourAreaKey>;
  /** The section switches open to this person (`openSectionSwitches`). */
  switches: ReadonlyArray<SectionSwitchKey>;
  /** "Skip the intro": saves the tour as seen and nothing else. */
  onSkip: () => void;
  /** The last screen's start: saves the tour as seen with each offered switch on or off. */
  onStart: (choices: SwitchChoices) => void;
  /** While the save is in flight. */
  saving?: boolean;
  /** The save's failure, shown above the buttons. */
  error?: string | null;
  /** The screen to open on (stories). */
  initialScreen?: number;
}

const HEADING_ID = "intro-tour-heading";

/**
 * The tour before set-up (Marc, 16 Dec 2026): a welcome, a screen for each open area with an
 * example and two points, then switches for the sections not everyone needs. All of them start
 * off. Each screen but the last offers "Skip the intro".
 */
export const IntroTour: FC<IntroTourProps> = ({
  areas,
  switches,
  onSkip,
  onStart,
  saving = false,
  error = null,
  initialScreen = 0,
}) => {
  const classes = introTourRecipe();
  const ukRules = useUkRules();
  const screens = tourScreens(areas, switches);
  const total = screens.length;
  const [index, setIndex] = useState(Math.min(Math.max(initialScreen, 0), total - 1));
  const [choices, setChoices] = useState<SwitchChoices>({});
  const headingRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const screen = screens[index];
  const isLast = index === total - 1;
  const step = index + 1;

  // A new screen takes focus to its heading, so a screen reader reads it from the top.
  useEffect(() => {
    if (!moved.current) {
      return;
    }
    headingRef.current?.querySelector<HTMLElement>(`#${HEADING_ID}`)?.focus();
  }, [index]);

  const go = (next: number) => {
    moved.current = true;
    setIndex(next);
  };

  const start = () => {
    // Every offered switch is saved, on or off: off is the starting place.
    onStart(Object.fromEntries(switches.map((key) => [key, choices[key] === true])));
  };

  const counter = (
    <p className={classes.counter} data-testid="intro-tour-counter" id="intro-tour-counter">
      <span aria-hidden="true" className={classes.dots}>
        {screens.map((item, i) => (
          <span
            className={classes.dot}
            data-current={i === index ? "" : undefined}
            key={item.kind === "area" ? item.area : item.kind}
          />
        ))}
      </span>
      <span aria-hidden="true" className={classes.count}>
        {step} of {total}
      </span>
      <VisuallyHidden>{TOUR_COPY.stepOf(step, total)}</VisuallyHidden>
    </p>
  );

  const nextLabel = (() => {
    if (screen.kind === "welcome") {
      return TOUR_COPY.welcome.start;
    }
    return isLast ? TOUR_COPY.switches.start : TOUR_COPY.next;
  })();

  const picture = (() => {
    if (screen.kind === "area") {
      return <IntroPicture area={screen.area} id="intro-tour-picture" />;
    }
    if (screen.kind === "switches") {
      return (
        <IntroPicture
          id="intro-tour-picture"
          tiles={switches.map((key) => SECTION_SWITCH_TILE[key])}
        />
      );
    }
    return (
      <span className={classes.logo}>
        <FlumpLogo id="intro-tour-picture" size="lg" />
      </span>
    );
  })();

  return (
    <div
      className={classes.root}
      data-screen={screen.kind}
      data-testid="intro-tour"
      id="intro-tour"
    >
      <div className={classes.bar}>
        <span className={classes.brand}>
          <FlumpLogo size="sm" />
          Flump
        </span>
        {isLast ? null : (
          <Button
            className={classes.skip}
            data-testid="intro-tour-skip"
            disabled={saving}
            id="intro-tour-skip"
            onClick={onSkip}
            type="button"
            variant="link"
          >
            {TOUR_COPY.skip}
          </Button>
        )}
      </div>
      <div className={classes.body}>
        <Card
          aria-hidden={screen.kind === "welcome" ? true : undefined}
          className={classes.art}
          grain="standard"
        >
          {picture}
        </Card>
        <section aria-labelledby={HEADING_ID} className={classes.words} ref={headingRef}>
          {screen.kind === "welcome" ? (
            <>
              {counter}
              <h1 className={classes.heading} id={HEADING_ID} tabIndex={-1}>
                {TOUR_COPY.welcome.heading}
              </h1>
              <p className={classes.tagline}>{TOUR_COPY.welcome.tagline}</p>
              <p className={classes.line}>{TOUR_COPY.welcome.line}</p>
              <ul className={classes.chips}>
                {[TOUR_COPY.areaCount(areas.length), ...TOUR_COPY.welcome.chips].map((chip) => (
                  <li className={classes.chip} key={chip}>
                    {chip}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {screen.kind === "area" ? (
            <IntroPoints
              as="h1"
              before={counter}
              chip={{
                label: tourAreaCopy(screen.area, ukRules).area,
                tile: TOUR_AREA_VISUAL[screen.area].tile,
              }}
              heading={tourAreaCopy(screen.area, ukRules).heading}
              headingId={HEADING_ID}
              points={tourAreaCopy(screen.area, ukRules).points}
            />
          ) : null}
          {screen.kind === "switches" ? (
            <>
              {counter}
              <h1 className={classes.heading} id={HEADING_ID} tabIndex={-1}>
                {TOUR_COPY.switches.heading}
              </h1>
              <p className={classes.line}>{TOUR_COPY.switches.line}</p>
              <Card className={classes.switches} grain="standard">
                <SectionSwitchList
                  disabled={saving}
                  idPrefix="tour-switch"
                  isOn={(key) => choices[key] === true}
                  onChange={(key, on) => setChoices((now) => ({ ...now, [key]: on }))}
                  switches={switches}
                />
              </Card>
              <p className={classes.note}>{TOUR_COPY.switches.note}</p>
            </>
          ) : null}
          {error ? (
            <InlineAlert className={classes.error} id="intro-tour-error" tone="danger">
              {error}
            </InlineAlert>
          ) : null}
          <div className={classes.actions}>
            {index > 0 ? (
              <Button
                data-testid="intro-tour-back"
                disabled={saving}
                id="intro-tour-back"
                onClick={() => go(index - 1)}
                type="button"
                variant="secondary"
              >
                {TOUR_COPY.back}
              </Button>
            ) : null}
            <Button
              className={classes.next}
              data-testid="intro-tour-next"
              id="intro-tour-next"
              onClick={isLast ? start : () => go(index + 1)}
              pending={isLast && saving}
              type="button"
            >
              {nextLabel}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
};
