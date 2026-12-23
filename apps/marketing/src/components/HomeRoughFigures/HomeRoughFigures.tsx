import { useRef } from "react";
import type { FC, ReactNode } from "react";
import type { GsapKit } from "../../motion/loadGsapKit";
import { useGsapMoment } from "../../motion/useGsapMoment";
import { HomeWhereYouStand } from "../HomeWhereYouStand/HomeWhereYouStand";
import type { WhereYouStandParts } from "../HomeWhereYouStand/HomeWhereYouStand";
import { MarketingBand } from "../MarketingBand/MarketingBand";
import {
  legacyAnchor,
  startSubtitle,
  step,
  stepBody,
  stepList,
  stepNode,
  steps,
  stepsLine,
  stepsTrack,
  stepTitle,
  stepTry,
} from "./HomeRoughFigures.styles";

/** The band's anchor: the hero's call to action and the features index link here. */
export const START_IN_MINUTES_ID = "start";

/** Ids of the bands that merged into this one (16 Dec 2026): `/#rough-figures`, `/#where-you-stand`. */
export const LEGACY_ANCHORS = ["rough-figures", "where-you-stand"] as const;

const START_SUBTITLE =
  "Change the example figures below to your own ballpark figures. Nothing is saved or sent.";

/**
 * "Start in minutes" (E42 S5, renamed by the owner on 4 Dec 2026): what the reader does, in four
 * steps. Since 16 Dec 2026 (owner) the first two are done here: the first holds the five fields
 * and the second the three figures they make (`try`). The third says the ballpark picture can grow
 * sharper, kept optional in tone so it never takes back the promise that ballpark figures are
 * enough; the check-in stays last as the ongoing habit.
 */
const START_STEPS: ReadonlyArray<{
  id: string;
  title: string;
  body: string;
  try?: keyof WhereYouStandParts;
}> = [
  {
    id: "enter",
    title: "Enter ballpark figures",
    body: "Type in ballpark figures for what comes in, what goes out, what you own and what you owe. You do not need to log in to a bank.",
    try: "fields",
  },
  {
    id: "see",
    title: "See where you stand",
    body: "Your Home page in Flump starts with these three figures, worked out the same way.",
    try: "figures",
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
];

/**
 * Prototype 11's band moment (`SCROLL.moment`, 0.55 screens) scaled once by its pace of 1.4
 * (`pace.px` multiplies by the pace factor, which already holds the page's 1.4 scale). The steps
 * run over 1.4 times that.
 */
const MOMENT_SCREENS = 0.55 * 1.4;
/** The time between one step's circle filling and the next's, in timeline units. */
const STEP_GAP = 1.1;
/** How closely a scroll-linked moment follows the scroll, in seconds of soft lag (prototype 11). */
export const SCROLL_LAG = 0.8;

/** A scroll-linked moment's trigger: from the band nearing the screen over a share of screens. */
const momentScroll = (trigger: Element, screens: number) => ({
  trigger,
  start: "top 84%",
  end: () => `+=${Math.round(screens * window.innerHeight)}`,
  scrub: SCROLL_LAG,
  invalidateOnRefresh: true,
});

/**
 * Prototype 11's steps moment, tied to scroll: as the band rises through the screen the line draws
 * down through the steps, and each step's circle fills and the step settles 12px into place.
 * Scrolling back runs it back. The server HTML, no JavaScript and reduced motion show the finished
 * band (the line drawn, every circle filled). The calendar page that rose beside the steps gave
 * way to the fields and figures on 16 Dec 2026.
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
    // Only the words settle: the fields and figures in a step stay still while the visitor types.
    const words = Array.from(item.querySelectorAll(":scope > h3, :scope > p"));
    timeline.fromTo(words, { x: 12 }, { x: 0, duration: 0.9, ease: "calm" }, at);
  });
}

/** A step's hands-on part, under its words in the step's text column. */
const StepTry: FC<{ children: ReactNode }> = ({ children }) => (
  <div className={stepTry} data-step-try="">
    {children}
  </div>
);

/**
 * "Start in minutes" (ROLLOUT-PLAN M1, from prototype 11; with "Try it with ballpark figures"
 * merged in, owner, 16 Dec 2026): the four steps on one line, the first two with the visitor's
 * ballpark figures and the three figures they make (`HomeWhereYouStand`). The server HTML is the
 * finished band with the example figures (MK1). The hero's call to action moves here.
 */
export const HomeRoughFigures: FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  useGsapMoment(rootRef, roughFiguresMoment);

  return (
    <MarketingBand
      bubbles="a"
      id={START_IN_MINUTES_ID}
      stop="Start in minutes"
      subtitle={<span className={startSubtitle}>{START_SUBTITLE}</span>}
      title="Start in minutes"
      tone="card"
    >
      {/* Old links to the two bands that merged into this one land here. */}
      {LEGACY_ANCHORS.map((id) => (
        <span aria-hidden="true" className={legacyAnchor} id={id} key={id} />
      ))}
      <HomeWhereYouStand>
        {(parts) => (
          <div ref={rootRef}>
            <div className={steps} data-steps="">
              <span aria-hidden="true" className={stepsTrack}>
                <span className={stepsLine} data-steps-line="" />
              </span>
              <ol className={stepList}>
                {START_STEPS.map((item, index) => (
                  <li
                    aria-labelledby={`step-${item.id}`}
                    className={step}
                    data-step=""
                    key={item.id}
                  >
                    <span aria-hidden="true" className={stepNode} data-step-node="">
                      {index + 1}
                    </span>
                    <h3 className={stepTitle} id={`step-${item.id}`}>
                      {item.title}
                    </h3>
                    <p className={stepBody}>{item.body}</p>
                    {item.try && <StepTry>{parts[item.try]}</StepTry>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </HomeWhereYouStand>
    </MarketingBand>
  );
};
