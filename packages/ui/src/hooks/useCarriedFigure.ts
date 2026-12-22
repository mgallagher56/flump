import { durations, easings } from "@flump/tokens/native";
import type { RefObject } from "react";
import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { isReducedMotion } from "./usePrefersReducedMotion";

const TIMING: KeyframeAnimationOptions = {
  duration: durations.base,
  easing: `cubic-bezier(${easings.standard.join(", ")})`,
};

/** What gives a figure its look, copied so it draws the same outside its card. */
const LOOK = [
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "font-variant-numeric",
  "font-feature-settings",
  "letter-spacing",
  "line-height",
];

/** Where each figure stood on the page that is leaving, for as long as the change of page takes. */
const leaving = new Map<string, DOMRect>();

const onScreen = (box: DOMRect): boolean =>
  box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;

const carry = (node: HTMLElement, from: DOMRect, className: string): (() => void) | undefined => {
  const to = node.getBoundingClientRect();
  if (!onScreen(from) || !onScreen(to)) {
    return undefined;
  }
  const flight = document.createElement("span");
  // The drawn figure: a negative one also carries its spoken words, hidden from sight. Drawn from
  // an attribute, so the page never holds the same words twice.
  flight.dataset.carried = (node.querySelector('[aria-hidden="true"]') ?? node).textContent ?? "";
  flight.setAttribute("aria-hidden", "true");
  flight.className = className;
  const look = getComputedStyle(node.querySelector("*") ?? node);
  for (const property of LOOK) {
    flight.style.setProperty(property, look.getPropertyValue(property));
  }
  document.body.append(flight);
  const place = (box: DOMRect) =>
    `translate(${box.left}px, ${box.top}px) scale(${box.height / to.height})`;
  const trip = flight.animate([{ transform: place(from) }, { transform: place(to) }], TIMING);
  const hidden = node.animate([{ opacity: 0 }, { opacity: 0 }], TIMING);
  const land = () => flight.remove();
  trip.addEventListener("finish", land);
  return () => {
    land();
    hidden.cancel();
  };
};

/**
 * Carries a figure from the page that leaves to the same figure on the page that arrives: it moves
 * and grows in one piece, over the page fading in (STYLE-GUIDE 11.1). Both pages are live all the
 * while and the moving copy takes no taps.
 *
 * Both figures call this with one `name`. Nothing moves unless one leaves as the other arrives, both
 * are on screen and motion is allowed. `className` lays out the moving copy, a fixed layer that
 * draws its `data-carried`.
 */
export function useCarriedFigure(
  ref: RefObject<HTMLElement | null>,
  name: string,
  className: string,
): void {
  useIsomorphicLayoutEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }
    const from = leaving.get(name);
    let stop: (() => void) | undefined;
    if (from && typeof node.animate === "function" && !isReducedMotion()) {
      // After every layout effect, the one that puts the new page at its top included, and still
      // before the page is drawn.
      queueMicrotask(() => {
        stop = node.isConnected ? carry(node, from, className) : undefined;
      });
    }
    return () => {
      stop?.();
      // The page that arrives reads this in the same commit, before any microtask runs.
      leaving.set(name, node.getBoundingClientRect());
      queueMicrotask(() => leaving.delete(name));
    };
  }, [ref, name, className]);
}
