import { useCallback, useSyncExternalStore } from "react";
import { MOTION_ATTRIBUTE, MOTION_STORAGE_KEY } from "./motionScript";

export { MOTION_ATTRIBUTE, MOTION_INIT_SCRIPT, MOTION_STORAGE_KEY } from "./motionScript";

// The header's motion choice (`useMotionPreference`) lives in this module, beside the
// reduced-motion hook every route already loads, so a route that reads the choice adds no chunk of
// its own to the web app's first load.

const QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Set to `reduce` on `<html>` when the visitor has chosen to reduce motion on the page itself: the
 * marketing header's "Reduce motion" button, the web app header's "Pause motion" button, and the
 * pre-paint script that restores either choice (`MOTION_INIT_SCRIPT`).
 */
export const REDUCE_MOTION_ATTRIBUTE = MOTION_ATTRIBUTE;

function getMediaQueryList(): MediaQueryList | undefined {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return undefined;
  }
  return window.matchMedia(QUERY);
}

function chosenOnPage(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return document.documentElement.getAttribute(REDUCE_MOTION_ATTRIBUTE) === "reduce";
}

const systemAsks = () => getMediaQueryList()?.matches ?? false;

function subscribeSystem(onChange: () => void): () => void {
  const mql = getMediaQueryList();
  mql?.addEventListener("change", onChange);
  return () => mql?.removeEventListener("change", onChange);
}

function subscribeChosen(onChange: () => void): () => void {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: [REDUCE_MOTION_ATTRIBUTE] });
  return () => observer.disconnect();
}

function subscribe(onChange: () => void): () => void {
  const stopSystem = subscribeSystem(onChange);
  const stopChosen = subscribeChosen(onChange);
  return () => {
    stopSystem();
    stopChosen();
  };
}

/** True when the operating system asks for reduced motion, or the page's own choice does. */
export function isReducedMotion(): boolean {
  return systemAsks() || chosenOnPage();
}

// The server (and any environment without matchMedia) assumes motion is allowed. It knows neither
// the device setting nor the choice, so whatever reads them (aria-pressed, a glyph chosen in
// script) is corrected only at hydration. A toggle that must not change on screen then draws its
// look from the attribute and the media query in CSS, as the web app's Pause motion button does.
function getServerSnapshot(): boolean {
  return false;
}

/**
 * True when the operating system asks for reduced motion, or the page has been set to reduce it
 * (`REDUCE_MOTION_ATTRIBUTE`). Updates live when either changes.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, isReducedMotion, getServerSnapshot);
}

export interface MotionPreference {
  /** The operating system asks for reduced motion. It wins: the choice below cannot undo it. */
  readonly system: boolean;
  /**
   * The visitor pressed the header's "Reduce motion" (marketing) or "Pause motion" (web app), this
   * visit or an earlier one.
   */
  readonly chosen: boolean;
  /** Turns the visitor's choice on or off, for this page at once and for later visits. */
  readonly setChosen: (on: boolean) => void;
}

/**
 * The header's motion choice: "Reduce motion" on the marketing site (UX-GUIDELINES MK14), "Pause
 * motion" in the web app (AT1, G6), which stops the orbs' drift. It lives on `<html>` as
 * `data-motion="reduce"`, which the pre-paint script sets from storage (`MOTION_INIT_SCRIPT`), the
 * CSS motion conditions read and `usePrefersReducedMotion` folds into reduced motion, so the
 * choice and the system setting feed the one reduced-motion state. Storage is wrapped in
 * try/catch, as the theme's is: a blocked store keeps the choice for this page only. No cookie.
 */
export function useMotionPreference(): MotionPreference {
  const chosen = useSyncExternalStore(subscribeChosen, chosenOnPage, getServerSnapshot);
  const system = useSyncExternalStore(subscribeSystem, systemAsks, getServerSnapshot);
  const setChosen = useCallback((on: boolean) => {
    const root = document.documentElement;
    if (on) {
      root.setAttribute(REDUCE_MOTION_ATTRIBUTE, "reduce");
    } else {
      root.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
    }
    try {
      if (on) {
        localStorage.setItem(MOTION_STORAGE_KEY, "reduce");
      } else {
        localStorage.removeItem(MOTION_STORAGE_KEY);
      }
    } catch {
      // Storage blocked (a private window, a strict setting): the choice holds for this page.
    }
  }, []);
  return { system, chosen, setChosen };
}
