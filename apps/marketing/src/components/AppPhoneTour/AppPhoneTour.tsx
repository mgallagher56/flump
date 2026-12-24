import { Icon, IconButton, SegmentedControl, usePrefersReducedMotion } from "@repo/ui";
import { CirclePause, CirclePlay } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FC } from "react";
import { APP_PHONE_CAPTION, HOME_SHOT, PhoneShot } from "../AppPhone/AppPhone";
import type { PhoneShotProps } from "../AppPhone/AppPhone";
import { PhoneFrame } from "../PhoneFrame/PhoneFrame";
import { caption, controls, figure, playButton, screen, stage } from "./AppPhoneTour.styles";
import budgetDark from "./budget-dark.webp";
import budgetLight from "./budget-light.webp";
import checkInDark from "./check-in-dark.webp";
import checkInLight from "./check-in-light.webp";

/** How long each screen stays before the next one fades in. */
export const TOUR_STEP_MS = 4000;

type ScreenKey = "home" | "budget" | "check-in";

/** The screens in the order they are shown, each described with its own example figures. */
export const TOUR_SCREENS: ReadonlyArray<{ key: ScreenKey; label: string; shot: PhoneShotProps }> =
  [
    { key: "home", label: "Home", shot: HOME_SHOT },
    {
      key: "budget",
      label: "Budget",
      shot: {
        alt: "The Flump app's Your budget screen on an Android phone. It shows example figures: £307 left over each month, from £2,277 in and £1,820 going out, with £150 saved.",
        light: budgetLight,
        dark: budgetDark,
        loading: "lazy",
      },
    },
    {
      key: "check-in",
      label: "Check-in",
      shot: {
        alt: "The Flump app's monthly check-in on an Android phone. It shows example figures: account 3 of 6, a personal loan of £4,800, with a box for the amount owed now and buttons for Update and No change.",
        light: checkInLight,
        dark: checkInDark,
        loading: "lazy",
      },
    },
  ];

const OPTIONS = TOUR_SCREENS.map(({ key, label }) => ({ value: key, label }));

const watchTab = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const tabShown = () => document.visibilityState !== "hidden";

/**
 * The phone on the mobile app page, stepping through three screens of the app: Home, Budget and a
 * check-in (owner, 22 Dec 2026). It goes round once while it is on screen in the tab being read, and
 * comes to rest on Home. The button beside the choice pauses it or plays it again (WCAG 2.2.2), and reaching
 * for the choice stops it. With reduced motion, from the system or the header's button, it never plays by
 * itself and a picked screen shows at once. The server's page shows Home, so the page is complete
 * without a script. The captures are taken as `AppPhone`'s are: retake them with it.
 */
export const AppPhoneTour: FC = () => {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<ScreenKey>("home");
  const [playing, setPlaying] = useState(true);
  const [inView, setInView] = useState(false);
  const inFront = useSyncExternalStore(watchTab, tabShown, () => true);

  useEffect(() => {
    const phone = ref.current;
    if (!phone || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setInView(entries.at(-1)?.isIntersecting ?? false),
      { threshold: 0.5 },
    );
    observer.observe(phone);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView || !inFront || reduced) {
      return;
    }
    const timer = window.setTimeout(() => {
      const next = TOUR_SCREENS[TOUR_SCREENS.findIndex(({ key }) => key === current) + 1];
      setCurrent(next?.key ?? "home");
      setPlaying(next !== undefined);
    }, TOUR_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, inView, inFront, reduced, current]);

  const stop = () => setPlaying(false);

  return (
    <figure className={figure} data-app-phone="">
      <PhoneFrame>
        <div className={stage} ref={ref}>
          {TOUR_SCREENS.map(({ key, shot }) => (
            <div
              aria-hidden={key === current ? undefined : true}
              className={screen}
              data-current={key === current ? "" : undefined}
              data-tour-screen={key}
              key={key}
            >
              <PhoneShot {...shot} />
            </div>
          ))}
        </div>
      </PhoneFrame>
      <div className={controls}>
        {/* Picking the screen already shown changes nothing, so the reach is what stops the tour. */}
        <div onFocus={stop} onPointerDown={stop}>
          <SegmentedControl
            hideLegend
            legend="Screen shown on the phone"
            onValueChange={setCurrent}
            options={OPTIONS}
            value={current}
          />
        </div>
        <IconButton
          label={playing ? "Pause the screens" : "Play the screens"}
          className={playButton}
          onClick={() => setPlaying(!playing)}
          variant="ghost"
        >
          <Icon icon={playing ? CirclePause : CirclePlay} />
        </IconButton>
      </div>
      <figcaption className={caption}>{APP_PHONE_CAPTION}</figcaption>
    </figure>
  );
};
