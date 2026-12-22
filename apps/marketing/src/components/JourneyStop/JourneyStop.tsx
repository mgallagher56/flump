import { useEffect, useRef } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { SAMPLE_MOMENTS } from "../../motion/journey/sampleMoments";
import type { GsapKit } from "../../motion/loadGsapKit";
import {
  handoverSeconds,
  leaveSeconds,
  pairArrive,
  pairLeave,
  sampleArrive,
} from "../../motion/moments/arrive";
import { STOP_ARRIVE_EVENT } from "../../motion/moveToSection";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { WAITLIST_LABEL, waitlistHref } from "../../utils/site";
import { settleCounts } from "../CountUpFigure/countUpMoment";
import { settleDrawnCharts } from "../DrawnLineChart/drawChartMoment";
import { OrbDot } from "../GlassOrb/GlassOrb";
import { JourneySample } from "../JourneySample/JourneySample";
import { LitCtas } from "../LitCtas/LitCtas";
import * as s from "./JourneyStop.styles";
import { JOURNEY_REACH, journeyStopId } from "./journeyStops";
import type { JourneyStopCopy, StopsMode } from "./journeyStops";

export interface JourneyStopProps {
  stop: JourneyStopCopy;
  /** Its place in the journey, from 0: the sample swaps sides at every stop. */
  index: number;
  total: number;
  /** The journey's pinned changeovers are on (scripts ran, motion allowed, GSAP loaded). */
  live: boolean;
  /** How the stops play once live: changed over in place (the default), or scrolling with the page. */
  mode?: StopsMode;
}

/** A pair's leave, once built: the listeners set up before it read it from here. */
interface LeaveSlot {
  leave?: ReturnType<typeof pairLeave>;
}

const headerHeight = () => document.querySelector("header")?.offsetHeight ?? 0;
/** A frame's beat: it starts that far above its section (its negative top margin). */
const beatOf = (frame: Element | null | undefined) =>
  frame ? -(Number.parseFloat(getComputedStyle(frame).marginTop) || 0) : 0;

/**
 * A stop in `?stops=scroll`: the pair is never hidden and travels with the page, so only its
 * sample's moment plays, once, started as the sample's top comes into the window and finished by
 * time (MK2). A sample already in or past the window when this is set up, a stop the stop control
 * moves to (`STOP_ARRIVE_EVENT`) and a stop holding focus show it finished. Focus moving into a
 * stop outside its hold scrolls it to the nearer end of its hold, where its pair rests centred.
 */
function setUpScrollingStop(kit: GsapKit, root: HTMLElement): () => void {
  const frame = root.querySelector<HTMLElement>("[data-stop-frame]");
  const sampleRoot = root.querySelector<HTMLElement>("[data-sample]");
  const moment = sampleRoot ? SAMPLE_MOMENTS[sampleRoot.dataset.sample ?? ""] : undefined;
  const offs: Array<() => void> = [];
  const listen = (type: string, fn: () => void) => {
    root.addEventListener(type, fn);
    offs.push(() => root.removeEventListener(type, fn));
  };

  if (sampleRoot && moment) {
    const shown = root.contains(document.activeElement);
    const inView = sampleRoot.getBoundingClientRect().top < window.innerHeight;
    // Built only while the sample is still below the window, since its start state draws at once.
    if (!shown && !inView) {
      const tl = sampleArrive(kit, { root: sampleRoot, moment });
      kit.ScrollTrigger.create({
        trigger: sampleRoot,
        start: "top bottom",
        once: true,
        onEnter: () => {
          tl.play();
        },
      });
      const finish = () => {
        tl.progress(1);
      };
      listen(STOP_ARRIVE_EVENT, finish);
      listen("focusin", finish);
    }
  }

  // The hold runs from the section's top at the header to the frame's foot at the section's foot.
  listen("focusin", () => {
    if (!frame) {
      return;
    }
    const head = headerHeight();
    const box = root.getBoundingClientRect();
    const hold = root.offsetHeight - frame.offsetHeight;
    if (box.top <= head + 2 && box.top >= head - hold - 2) {
      return;
    }
    const top = box.top + window.scrollY - head + (box.top > head ? 0 : hold);
    window.scrollTo({ top, behavior: "auto" });
  });

  return () => {
    for (const off of offs) {
      off();
    }
    settleCounts(root);
    settleDrawnCharts(root);
  };
}

/** The page's call to action, lit as the hero's (prototype 11's `LitCtas`), closing the journey. */
const StopCtas: FC = () => (
  <div className={s.ctas}>
    <LitCtas href={waitlistHref()} label={WAITLIST_LABEL} />
  </div>
);

/**
 * One stop of the journey (prototype 11's `stops/JourneyStop.tsx`): "N of 6", the title, lead, one
 * fact and a link (the last stop: Join the waitlist), beside its sample, sides swapping at
 * every stop. A section in the page's stop control (`data-home-section`).
 *
 * The server render, no JavaScript and reduced motion: a plain section, everything finished and
 * visible (MK1). Live: scroll triggers the changeover and time completes it (MK2). Half a beat
 * before the section's top reaches the header the previous pair leaves (lifting and fading
 * together, on time) and, half way through that, this pair sets off on one timeline with its sample's moment, never
 * scrubbed; scrolling back reverses it, this pair going quickly and the previous returning. At
 * rest nothing in the frame moves (MK3). The last pair does not leave, and the empty foot of its
 * frame is trimmed so no empty screen follows. A stop reached by a jump is shown finished at once.
 *
 * Moving to a stop by the stop control sends it `STOP_ARRIVE_EVENT`: it shows finished at once,
 * the previous pair goes and the next one hides, so its heading can take focus and nothing covers
 * it. A waiting or departed pair is hidden by opacity, not visibility, so its links stay in the Tab
 * order: when one takes focus the stop does the same and scrolls to where it rests (its section top
 * under the header), so every stop's link is reached by Tab in order and shown finished (MK2). A
 * stop that already holds focus when its motion is set up starts finished.
 *
 * With `mode` "scroll" (`?stops=scroll`) there is no changeover: the pair scrolls in with the page,
 * holds centred, then scrolls out (`setUpScrollingStop`).
 */
export const JourneyStop: FC<JourneyStopProps> = ({
  stop,
  index,
  total,
  live,
  mode = "pinned",
}) => {
  const ref = useRef<HTMLElement>(null);
  const id = journeyStopId(stop.key);
  const titleId = `${id}-title`;
  const last = index === total - 1;

  // The last frame is a full screen but its pair is often shorter: pull what follows up over the
  // empty foot, so no empty screen follows the journey. Set as soon as the journey is live, not
  // when its motion loads near the viewport, so the page's length is final from the start and
  // never shrinks while the visitor reads (MK11: the page lays out the same live or still).
  useEffect(() => {
    const root = ref.current;
    const frame = root?.querySelector<HTMLElement>("[data-stop-frame]");
    const pairEl = root?.querySelector<HTMLElement>("[data-stop-pair]");
    if (!live || !last || !root || !frame || !pairEl) {
      return;
    }
    const trim = () => {
      const empty = frame.getBoundingClientRect().bottom - pairEl.getBoundingClientRect().bottom;
      root.style.marginBottom = `${-Math.max(0, Math.round(empty - 56))}px`;
    };
    trim();
    if (typeof ResizeObserver === "undefined") {
      return () => {
        root.style.marginBottom = "";
      };
    }
    const observer = new ResizeObserver(trim);
    observer.observe(frame);
    observer.observe(pairEl);
    return () => {
      observer.disconnect();
      root.style.marginBottom = "";
    };
  }, [live, last]);

  useGsapMoment(
    ref,
    (kit, root) => {
      if (!live) {
        return;
      }
      if (mode === "scroll") {
        return setUpScrollingStop(kit, root);
      }
      const { ScrollTrigger, gsap } = kit;
      const frame = root.querySelector<HTMLElement>("[data-stop-frame]");
      const pairEl = root.querySelector<HTMLElement>("[data-stop-pair]");
      const sampleRoot = root.querySelector<HTMLElement>("[data-sample]");
      if (!frame || !pairEl) {
        return;
      }
      const next = root.nextElementSibling instanceof HTMLElement ? root.nextElementSibling : null;
      const nextIsStop = next?.hasAttribute("data-journey-stop") ?? false;
      const nextFrame = nextIsStop ? next?.querySelector("[data-stop-frame]") : null;
      // The span between this stop's top and the next one's.
      const span = () =>
        next && nextIsStop
          ? next.offsetTop - root.offsetTop
          : root.offsetHeight - frame.offsetHeight;
      const leaveS = leaveSeconds();
      const handoverS = handoverSeconds();
      const prev =
        root.previousElementSibling instanceof HTMLElement ? root.previousElementSibling : null;
      const prevIsStop = prev?.hasAttribute("data-journey-stop") ?? false;
      const offs: Array<() => void> = [];
      const listen = (target: HTMLElement, type: string, fn: () => void) => {
        target.addEventListener(type, fn);
        offs.push(() => target.removeEventListener(type, fn));
      };

      // Arrive: one timeline for both sides, setting off while the previous pair is still going.
      const tl = pairArrive(kit, {
        sides: Array.from(root.querySelectorAll("[data-stop-side]")),
        lines: Array.from(root.querySelectorAll("[data-stop-panel] > *")),
        sample: sampleRoot
          ? { root: sampleRoot, moment: SAMPLE_MOMENTS[sampleRoot.dataset.sample ?? ""] }
          : undefined,
      });
      const arrive = gsap.timeline({ paused: true });
      arrive.add(tl, index === 0 ? 0 : handoverS);

      ScrollTrigger.create({
        // The first pair has none to replace: it arrives as its frame comes up the screen.
        trigger: index === 0 ? frame : root,
        start: () => (index === 0 ? "top 75%" : `top top+=${headerHeight() + beatOf(frame) * 0.5}`),
        invalidateOnRefresh: true,
        onEnter: () => {
          // Reached by a jump: the section top is already at the header, so show it finished.
          if (index > 0 && root.getBoundingClientRect().top <= headerHeight() + 2) {
            arrive.timeScale(1).progress(1);
            return;
          }
          arrive.timeScale(1).play();
        },
        onLeaveBack: () => {
          arrive.timeScale(arrive.duration() / leaveS).reverse();
        },
      });
      // The previous stop is shown: this pair, which comes after it in the page, hides at once.
      if (prev && prevIsStop) {
        listen(prev, STOP_ARRIVE_EVENT, () => {
          arrive.pause().progress(0);
        });
      }

      // Shown now (the stop control, or focus): finished, never half-faded (MK2).
      // The leave is built further down, after the listeners that read it.
      const late: LeaveSlot = {};
      let back: ReturnType<typeof gsap.delayedCall> | undefined;
      const shown = () => arrive.progress() === 1 && (late.leave?.progress() ?? 0) === 0;
      listen(root, STOP_ARRIVE_EVENT, () => {
        back?.kill();
        late.leave?.pause(0);
        arrive.timeScale(1).progress(1);
      });
      listen(root, "focusin", () => {
        if (shown()) {
          return;
        }
        root.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
        // Rest where scroll would have brought it, so the triggers agree with what shows.
        const top = root.getBoundingClientRect().top + window.scrollY - headerHeight();
        window.scrollTo({ top, behavior: "auto" });
      });
      const removeListeners = () => {
        for (const off of offs) {
          off();
        }
      };
      // Focus came first (the stop control or Tab reached the stop before its motion was set up,
      // as on a slow device): show it finished now, so the arrive never hides what holds focus.
      const holdsFocus = (el: Element) => el.contains(document.activeElement);
      if (holdsFocus(root)) {
        arrive.timeScale(1).progress(1);
      }

      if (last) {
        return () => {
          removeListeners();
          settleCounts(root);
          settleDrawnCharts(root);
        };
      }

      // Leave: at the next stop's changeover point, both sides together.
      const pairLeaves = pairLeave(kit, pairEl);
      late.leave = pairLeaves;
      // The next stop is shown: this pair has gone.
      if (next && nextIsStop) {
        listen(next, STOP_ARRIVE_EVENT, () => {
          back?.kill();
          pairLeaves.progress(1);
        });
        // Already shown, holding focus, before this stop was set up: gone at once.
        if (holdsFocus(next)) {
          pairLeaves.progress(1);
        }
      }
      ScrollTrigger.create({
        trigger: root,
        start: () => `top top+=${headerHeight() + beatOf(nextFrame) * 0.5 - span()}`,
        invalidateOnRefresh: true,
        onEnter: () => {
          back?.kill();
          if (next && next.getBoundingClientRect().top <= headerHeight() + 2) {
            pairLeaves.progress(1);
          } else {
            pairLeaves.play();
          }
        },
        // The next pair goes first, and this one sets off while it is still going. Turned back
        // before half way, the next pair has not set off yet: this one comes straight back.
        onLeaveBack: () => {
          back?.kill();
          if (pairLeaves.progress() < 0.5) {
            pairLeaves.reverse();
            return;
          }
          back = gsap.delayedCall(handoverS, () => {
            pairLeaves.reverse();
          });
        },
      });
      return () => {
        removeListeners();
        back?.kill();
        settleCounts(root);
        settleDrawnCharts(root);
      };
    },
    [live, index, total, mode],
    { reach: JOURNEY_REACH },
  );

  return (
    <section
      aria-labelledby={titleId}
      className={s.stop}
      data-card-side={index % 2 === 0 ? "right" : "left"}
      data-home-section=""
      data-home-section-line="0.02"
      data-home-section-name={stop.short}
      data-journey-stop=""
      data-stop={index + 1}
      data-stop-key={stop.key}
      id={id}
      ref={ref}
    >
      <div className={s.frame} data-stop-frame="">
        <div
          className={s.pair({ sampleSide: index % 2 === 0 ? "right" : "left" })}
          data-stop-pair=""
        >
          <div className={s.side} data-stop-side="text">
            <div className={s.panel} data-stop-panel="">
              <p className={s.kicker} data-stop-kicker="">
                <OrbDot tone={stop.dot} />
                <span>
                  {index + 1} of {total}
                </span>
              </p>
              <h2 className={s.title} id={titleId}>
                {stop.title}
              </h2>
              <p className={s.lead}>{stop.lead}</p>
              {stop.fact && <p className={s.fact}>{stop.fact}</p>}
              {stop.link ? (
                <p>
                  <Link className={s.link} to={stop.link.to}>
                    {stop.link.label}
                  </Link>
                </p>
              ) : (
                <StopCtas />
              )}
            </div>
          </div>
          <div className={s.side} data-stop-side="sample">
            <JourneySample stop={stop.key} />
          </div>
        </div>
      </div>
    </section>
  );
};
