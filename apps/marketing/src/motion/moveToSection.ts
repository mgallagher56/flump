/**
 * Moving to a section of the home page: the section control's next and previous, and the hero's
 * call to action to "Start in minutes" (through `useMoveToSectionClick`). Kept apart from the
 * control, and out of the shared call to action (`LitCtas`), so the pages that load that button
 * first carry none of it.
 */

/**
 * Sent (not bubbling) to a stop just before the control moves to it: a stop whose content waits
 * for scroll (a journey stop's arrive) shows itself finished at once, so its heading can take
 * focus. A stop with nothing waiting ignores it.
 */
export const STOP_ARRIVE_EVENT = "home-stop-arrive";

/** How long a smooth move keeps its stop in place against the page measuring itself again. */
export const STOP_HOLD_MS = 4000;
/** How often a held move checks where the page is. */
export const STOP_HOLD_TICK_MS = 200;

/**
 * What a held move does on a check: nothing when the page is within 2px of the stop's place, or
 * while a smooth scroll is still on its way; a jump to the place when the scroll has stopped short
 * of it (`stopped`: the scroll ended, or it has not moved since the last check).
 */
export function holdAction(state: {
  readonly y: number;
  readonly top: number;
  readonly stopped: boolean;
}): "stay" | "jump" {
  return Math.abs(state.y - state.top) > 2 && state.stopped ? "jump" : "stay";
}

/** Ends the move being held, whoever started it: two holds would pull the page both ways. */
let endHeldMove: (() => void) | undefined;

/** Anything the reader does to scroll by themselves: a held move lets go at once. */
const READER_SCROLL_EVENTS = [
  "wheel",
  "touchstart",
  "touchmove",
  "keydown",
  "pointerdown",
] as const;

/**
 * A press on a button marked `data-moves-page`, which starts the next move, and that ends this hold
 * (`endHeldMove`). Letting go on the press would leave the page unheld until the click: a scroll
 * still on its way was then counted as the reader's, so pressing Next again soon after went to the
 * same section twice.
 */
const pressesMoveButton = (event: Event) => {
  const presses =
    event instanceof KeyboardEvent
      ? event.key === "Enter" || event.key === " "
      : event.type === "pointerdown" || event.type === "touchstart";
  return (
    presses && event.target instanceof Element && event.target.closest("[data-moves-page]") !== null
  );
};

/**
 * Keeps a smooth move's stop in place for `STOP_HOLD_MS`. A smooth scroll stops short when the page
 * measures itself again on the way (a band's real size arriving makes ScrollTrigger refresh, which
 * resets the scroll, sometimes before the scroll has moved at all, so no scroll end follows), and
 * the hero's pin can lengthen the page above the stop after it lands. So at every scroll end, and
 * every `STOP_HOLD_TICK_MS`, a scroll that has stopped away from the stop's place jumps the rest; a
 * second smooth scroll would be stopped the same way. The reader scrolling by themselves ends the
 * hold, so a later scroll is never pulled back. `onJump` runs after each jump (the page passing
 * the stop on the way may have started its changeover). `onRelease` runs when the hold ends,
 * however it ends. Returns the function that ends it.
 */
function holdMove(targetTop: () => number, onJump: () => void, onRelease: () => void): () => void {
  let lastY = window.scrollY;
  const check = (ended: boolean) => {
    const y = window.scrollY;
    const top = targetTop();
    const stopped = ended || Math.abs(y - lastY) < 1;
    lastY = y;
    if (holdAction({ y, top, stopped }) === "jump") {
      window.scrollTo({ top, behavior: "auto" });
      // Where the jump lands, so the next check does not take the jump for a scroll on its way.
      lastY = window.scrollY;
      onJump();
    }
  };
  const onEnd = () => check(true);
  const onReader = (event: Event) => {
    if (!pressesMoveButton(event)) {
      end();
    }
  };
  const tick = window.setInterval(() => check(false), STOP_HOLD_TICK_MS);
  const end = () => {
    window.clearInterval(tick);
    window.clearTimeout(limit);
    window.removeEventListener("scrollend", onEnd);
    for (const type of READER_SCROLL_EVENTS) {
      window.removeEventListener(type, onReader, true);
    }
    if (endHeldMove === end) {
      endHeldMove = undefined;
    }
    onRelease();
  };
  endHeldMove = end;
  const limit = window.setTimeout(end, STOP_HOLD_MS);
  window.addEventListener("scrollend", onEnd);
  for (const type of READER_SCROLL_EVENTS) {
    window.addEventListener(type, onReader, { capture: true, passive: true });
  }
  return end;
}

/** The site header's height, which a section lands just under. */
export const headerHeight = () => document.querySelector("header")?.offsetHeight ?? 0;

export interface MoveToSectionOptions {
  /** Reduced motion: jump, with no smooth scroll and no hold. */
  reduced: boolean;
  /** Runs when a smooth move's hold ends, however it ends. */
  onRelease?: () => void;
}

/**
 * Moves to a section of the home page as the section control does: tells it to finish arriving
 * (`STOP_ARRIVE_EVENT`), scrolls it to just under the header (smooth unless motion is reduced,
 * then held there while the page settles: `holdMove`) and moves focus to its heading, so a
 * keyboard or screen reader user lands where a sighted one does. The hero's call to
 * action uses it for "Start in minutes". Returns the function that ends a smooth move's hold, or
 * undefined for a jump.
 */
export function moveToSection(
  stop: HTMLElement,
  { reduced, onRelease }: MoveToSectionOptions,
): (() => void) | undefined {
  endHeldMove?.();
  // Finished first: a heading still hidden for its arrive cannot take focus.
  const arrive = () => stop.dispatchEvent(new CustomEvent(STOP_ARRIVE_EVENT));
  arrive();
  const behavior = reduced ? "auto" : "smooth";
  const targetTop = () => stop.getBoundingClientRect().top + window.scrollY - headerHeight();
  window.scrollTo({ top: targetTop(), behavior });
  // After a jump the stop is shown finished again, in case the page passed it on the way.
  const finish =
    behavior === "smooth" ? holdMove(targetTop, arrive, () => onRelease?.()) : undefined;
  const headingId = stop.getAttribute("aria-labelledby")?.split(" ")[0];
  const heading = headingId ? document.getElementById(headingId) : null;
  const target = heading ?? stop;
  if (!target.hasAttribute("tabindex")) {
    target.setAttribute("tabindex", "-1");
  }
  target.focus({ preventScroll: true });
  return finish;
}
