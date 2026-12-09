import { DocumentIllustration } from "@repo/ui";
import { useRef } from "react";
import type { FC } from "react";
import type { GsapKit } from "../../motion/loadGsapKit";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import {
  roughLayout,
  roughPicture,
  step,
  stepBody,
  stepList,
  stepNode,
  steps,
  stepsLine,
  stepsTrack,
  stepTitle,
} from "./HomeRoughFigures.styles";

/**
 * "Start in minutes" (E42 S5, renamed by the owner on 4 Dec 2026): what the reader does, in four
 * steps. The third says the rough picture can grow sharper, kept optional in tone so it never
 * takes back the promise that rough is fine; the check-in stays last as the ongoing habit.
 */
export const ROUGH_FIGURE_STEPS = [
  {
    id: "enter",
    title: "Enter ballpark figures",
    body: "Type in ballpark figures for what you own, what you owe, what comes in and what goes out. You do not need to log in to a bank.",
  },
  {
    id: "see",
    title: "See where you stand",
    body: "Your Home page shows your net worth, what is left over each month and your breathing room.",
  },
  {
    id: "detail",
    title: "Add detail when you're ready",
    body: "Swap a ballpark figure for the one on your statement, one account at a time, when it suits you. The more you add, the sharper your picture.",
  },
  {
    id: "check-in",
    title: "Check in once a month",
    body: "A short check-in asks for the new balances, and the history page shows how they have changed.",
  },
] as const;

/**
 * Prototype 11's band moment (`SCROLL.moment`, 0.55 screens) scaled once by its pace of 1.4
 * (`pace.px` multiplies by the pace factor, which already holds the page's 1.4 scale). The steps
 * run over 1.4 times that, the calendar page over 1.6 times it.
 */
const MOMENT_SCREENS = 0.55 * 1.4;
/** The time between one step's circle filling and the next's, in timeline units. */
const STEP_GAP = 1.1;
/** How closely a scroll-linked moment follows the scroll, in seconds of soft lag (prototype 11). */
export const SCROLL_LAG = 0.8;

/** A scroll-linked moment's trigger: from the band nearing the screen over a share of screens. */
export const momentScroll = (trigger: Element, screens: number) => ({
  trigger,
  start: "top 84%",
  end: () => `+=${Math.round(screens * window.innerHeight)}`,
  scrub: SCROLL_LAG,
  invalidateOnRefresh: true,
});

/**
 * Prototype 11's rough figures moment, tied to scroll: as the band rises through the screen the
 * line draws down through the steps, each step's circle fills and the step settles 12px into place,
 * and the calendar page rises beside them. Scrolling back runs it back. The server HTML, no
 * JavaScript and reduced motion show the finished band (the line drawn, every circle filled).
 */
export function roughFiguresMoment({ gsap }: GsapKit, root: HTMLElement): undefined {
  const line = root.querySelector("[data-steps-line]");
  const steps = root.querySelector("[data-steps]");
  if (!line || !steps) {
    return;
  }
  const items = Array.from(root.querySelectorAll("[data-step]"));
  const timeline = gsap.timeline({
    // Each step keeps prototype 11's pace: the run grows with the steps beyond its three.
    scrollTrigger: momentScroll(steps, MOMENT_SCREENS * 1.4 * (items.length / 3)),
    defaults: { ease: "none" },
  });
  // The line reaches the last circle 0.8 after the one before it lights (3 units for three steps).
  timeline.fromTo(
    line,
    { scaleY: 0 },
    { scaleY: 1, duration: (items.length - 1) * STEP_GAP + 0.8 },
    0,
  );
  items.forEach((item, index) => {
    const at = index * STEP_GAP;
    const node = item.querySelector("[data-step-node]");
    if (node) {
      timeline.fromTo(node, { "--lit": 0 }, { "--lit": 1, duration: 0.5 }, at);
    }
    timeline.fromTo(item, { x: 12 }, { x: 0, duration: 0.9, ease: "calm" }, at);
  });
  const picture = root.querySelector("[data-steps-picture]");
  if (!picture) {
    return;
  }
  gsap
    .timeline({
      scrollTrigger: momentScroll(picture, MOMENT_SCREENS * 1.6),
      defaults: { ease: "calm" },
    })
    .fromTo(picture, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 1 }, 0);
}

/**
 * "Start in minutes" (ROLLOUT-PLAN M1, from prototype 11): the four steps on one line,
 * with the check-in calendar page beside them from 60rem.
 */
export const HomeRoughFigures: FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  useGsapMoment(rootRef, roughFiguresMoment);

  return (
    <MarketingBand
      bubbles="a"
      id="rough-figures"
      stop="Start in minutes"
      title="Start in minutes"
      tone="card"
    >
      <div className={roughLayout} ref={rootRef}>
        <div className={steps} data-steps="">
          <span aria-hidden="true" className={stepsTrack}>
            <span className={stepsLine} data-steps-line="" />
          </span>
          <ol className={stepList}>
            {ROUGH_FIGURE_STEPS.map((item, index) => (
              <li aria-labelledby={`step-${item.id}`} className={step} data-step="" key={item.id}>
                <span aria-hidden="true" className={stepNode} data-step-node="">
                  {index + 1}
                </span>
                <h3 className={stepTitle} id={`step-${item.id}`}>
                  {item.title}
                </h3>
                <p className={stepBody}>{item.body}</p>
              </li>
            ))}
          </ol>
        </div>
        <div
          className={roughPicture}
          data-steps-picture=""
          data-testid="rough-figures-illustration"
        >
          <DocumentIllustration scene="check-in" size="xl" palette="orb" />
        </div>
      </div>
    </MarketingBand>
  );
};
