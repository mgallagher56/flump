import { openAlwaysNames, setupTourAreas, straightInArea } from "@flump/api-contract";
import type { FeatureKey, SettingsSwitchKey, SetupPickKey, TourAreaKey } from "@flump/api-contract";
import { SECTION_SWITCH_COPY, tourAreaCopy, TOUR_COPY } from "@flump/copy/intro";
import { SETUP_QUESTION } from "@flump/copy/onboarding";
import { Button, Card, FlumpLogo, InlineAlert, VisuallyHidden } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { useUkRules } from "~/hooks/useUkRules";
import { TOUR_AREA_VISUAL } from "../../introVisuals";
import { IntroPicture } from "../IntroPicture/IntroPicture";
import { IntroPoints } from "../IntroPoints/IntroPoints";
import { SetupQuestion } from "../SetupQuestion/SetupQuestion";
import { introTourRecipe } from "./IntroTour.styles";

/** A screen of the tour: the welcome, the question, or one area. */
export type TourScreen =
  | { readonly kind: "welcome" | "question" }
  | { readonly kind: "area"; readonly area: TourAreaKey };

/**
 * The screens shown: the welcome, the question while it has an answer to offer, then a short look
 * at Budget and the areas picked. The counter counts these.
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
  /** While the save is in flight. */
  saving?: boolean;
  /** The save's failure, shown above the buttons. */
  error?: string | null;
  /** The screen to open on (stories). */
  initialScreen?: number;
}

const HEADING_ID = "intro-tour-heading";

/**
 * The start of set-up (Marc, 16 and 22 Dec 2026): a welcome, the one question about what Flump
 * should help with, then one to three area screens with an example and two points. Someone here
 * only for an area that needs no figures can go straight to it.
 */
export const IntroTour: FC<IntroTourProps> = ({
  features,
  offered,
  initialPicks = [],
  onFinish,
  onGoStraightTo,
  saving = false,
  error = null,
  initialScreen = 0,
}) => {
  const classes = introTourRecipe();
  const ukRules = useUkRules();
  const [tickedAtStart] = useState(initialPicks);
  const [picks, setPicks] = useState<ReadonlyArray<SetupPickKey>>(initialPicks);
  const screens = tourScreens(offered, setupTourAreas(features, picks));
  const total = screens.length;
  const [stored, setIndex] = useState(Math.max(initialScreen, 0));
  const index = Math.min(stored, total - 1);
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

  const finish = () => onFinish(picks, tickedAtStart);
  const straightIn = screen.kind === "question" ? straightInArea(picks) : null;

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
      return TOUR_COPY.welcome.begin;
    }
    return isLast ? TOUR_COPY.switches.start : TOUR_COPY.next;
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
        {isLast && screen.kind !== "question" ? null : (
          <Button
            className={classes.skip}
            data-testid="intro-tour-skip"
            disabled={saving}
            id="intro-tour-skip"
            onClick={finish}
            type="button"
            variant="link"
          >
            {SETUP_QUESTION.skip}
          </Button>
        )}
      </div>
      <div className={classes.body} data-wide={screen.kind === "question" ? "" : undefined}>
        {screen.kind === "question" ? null : (
          <Card
            aria-hidden={screen.kind === "welcome" ? true : undefined}
            className={classes.art}
            grain="standard"
          >
            {screen.kind === "area" ? (
              <IntroPicture area={screen.area} id="intro-tour-picture" />
            ) : (
              <span className={classes.logo}>
                <FlumpLogo id="intro-tour-picture" size="lg" />
              </span>
            )}
          </Card>
        )}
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
                {TOUR_COPY.welcome.chips.map((chip) => (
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
          {screen.kind === "question" ? (
            <>
              {counter}
              <h1 className={classes.heading} id={HEADING_ID} tabIndex={-1}>
                {SETUP_QUESTION.heading}
              </h1>
              <p className={classes.line}>{SETUP_QUESTION.line}</p>
              <SetupQuestion
                disabled={saving}
                labelledBy={HEADING_ID}
                offered={offered}
                onChange={setPicks}
                picks={picks}
              />
              <p className={classes.note}>{SETUP_QUESTION.always(openAlwaysNames(features))}</p>
            </>
          ) : null}
          {error ? (
            <InlineAlert className={classes.error} id="intro-tour-error" tone="danger">
              {error}
            </InlineAlert>
          ) : null}
          <div className={classes.actions} data-stacked={straightIn ? "" : undefined}>
            {straightIn ? (
              <Button
                className={classes.next}
                data-testid="setup-straight-in"
                id="setup-straight-in"
                onClick={() => onGoStraightTo(straightIn, picks, tickedAtStart)}
                pending={saving}
                type="button"
              >
                {SETUP_QUESTION.goStraightTo(SECTION_SWITCH_COPY[straightIn].label)}
              </Button>
            ) : index > 0 ? (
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
              disabled={straightIn !== null && saving}
              id="intro-tour-next"
              onClick={isLast ? finish : () => go(index + 1)}
              pending={isLast && !straightIn && saving}
              type="button"
              variant={straightIn ? "secondary" : undefined}
            >
              {straightIn ? SETUP_QUESTION.figuresFirst : nextLabel}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
};
