import { calmEase, calmInOutEase } from "@repo/ui";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/*
 * GSAP 3.15.1 with the plugins the home page uses, registered once (UX-GUIDELINES MK12; licence in
 * docs/legal/third-party-licences.md). Never imported statically: `loadGsapKit` loads this module
 * after first paint and never under reduced motion, so it is never in the first download. Scroll
 * stays native: no ScrollSmoother and no wheel capture.
 *
 * The two eases are the marketing tokens (`easings.marketing.calm` and `calmInOut`) as functions,
 * so a timeline follows the same curve as the CSS. Nothing overshoots (MK4).
 */
gsap.registerPlugin(ScrollTrigger, Flip);
gsap.registerEase("calm", calmEase);
gsap.registerEase("calmInOut", calmInOutEase);

/*
 * Moments keep time on a slow device (MK2: time completes). GSAP's default counts any frame over
 * 500 ms as 33 ms, so while the 3D scene held up frames for seconds at a time, a stop's words stayed
 * half-faded for dozens of frames. A late frame now counts as 500 ms, so a moment is over in a few.
 * Not its whole length: GSAP starts a moment from the last frame's time, so one triggered by the
 * first scroll after a hold, or left waiting in a hidden tab, would be finished before it was seen;
 * now it loses half a second at most.
 */
gsap.ticker.lagSmoothing(500, 500);

export { Flip, gsap, ScrollTrigger };
