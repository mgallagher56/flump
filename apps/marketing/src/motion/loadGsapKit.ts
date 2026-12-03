import { isReducedMotion } from "@repo/ui";

/** The GSAP module, once loaded. */
export type GsapKit = typeof import("./gsapKit");

let painted: Promise<void> | undefined;

/**
 * Resolves after the page has loaded and the browser has had an idle moment: the earliest a motion
 * library may start downloading (MK12: GSAP and three.js load after first paint). Never rejects.
 */
export function afterFirstPaint(): Promise<void> {
  painted ??= new Promise((resolve) => {
    const idle = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => resolve(), { timeout: 1500 });
      } else {
        window.setTimeout(resolve, 200);
      }
    };
    if (document.readyState === "complete") {
      idle();
    } else {
      window.addEventListener("load", idle, { once: true });
    }
  });
  return painted;
}

/**
 * Runs `load` (a motion library's dynamic import) after first paint, unless reduced motion has
 * come on meanwhile. Callers check reduced motion before they ask, but the wait outlives that
 * check: "Reduce motion" pressed during it (MK14) must cancel the download, not just its use. Then
 * nothing is imported, the promise never settles (the callers waiting on it were cancelled by the
 * same press) and `forget` drops the loader's memo, so motion turned back on can still load it.
 */
export function importAfterFirstPaint<T>(load: () => Promise<T>, forget: () => void): Promise<T> {
  return afterFirstPaint().then(() => {
    if (!isReducedMotion()) {
      return load();
    }
    forget();
    return new Promise<never>(() => {});
  });
}

let kit: Promise<GsapKit> | undefined;

/**
 * GSAP and its plugins, loaded once after first paint (`importAfterFirstPaint`). Callers check
 * reduced motion first (the hooks in this folder do), so with reduced motion this is never called
 * and GSAP never downloads.
 */
export function loadGsapKit(): Promise<GsapKit> {
  kit ??= importAfterFirstPaint(
    () => import("./gsapKit"),
    () => {
      kit = undefined;
    },
  );
  return kit;
}
