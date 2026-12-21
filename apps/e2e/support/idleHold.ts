import type { BrowserContext, Page } from "@playwright/test";

/*
 * Holds the window in which "Reduce motion" can race a motion library's download. The marketing
 * site loads GSAP and three.js after the browser's first idle moment after load (MK12), asked for
 * when a band comes within a screen and a half (the loaders' IntersectionObservers, all with the
 * root margin below). `holdIdle` keeps every idle callback until `releaseIdle`, so a press made
 * in between always lands inside that wait, and records which of those observers have fired.
 */

/**
 * The root margin of the observers that ask for a motion library (useGsapMoment, SceneStage). The
 * journey's scene and stops ask from three screens (JOURNEY_REACH), so `entered` does not see them,
 * and the scene asks only from the first scroll when the journey starts below the fold.
 */
const MOTION_RANGE = "150% 0px 150% 0px";

interface IdleHold {
  release(): void;
  /** At least one motion-range observer watches `selector`'s element, and every one has fired. */
  entered(selector: string): boolean;
}

/** Holds idle callbacks and records motion-range observers on every page of `target`. */
export async function holdIdle(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript((range: string) => {
    const held: Array<() => void> = [];
    const watched: Array<{ observer: IntersectionObserver; target: Element; fired: boolean }> = [];
    window.requestIdleCallback = (callback) => {
      held.push(() => callback({ didTimeout: false, timeRemaining: () => 50 }));
      return held.length;
    };
    const Native = window.IntersectionObserver;
    window.IntersectionObserver = class extends Native {
      readonly #motion: boolean;
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super((entries, observer) => {
          callback(entries, observer);
          for (const entry of entries) {
            if (!entry.isIntersecting) {
              continue;
            }
            for (const w of watched) {
              if (w.observer === observer && w.target === entry.target) {
                w.fired = true;
              }
            }
          }
        }, options);
        this.#motion = options?.rootMargin === range;
      }
      override observe(element: Element): void {
        if (this.#motion) {
          watched.push({ observer: this, target: element, fired: false });
        }
        super.observe(element);
      }
    };
    const hold: IdleHold = {
      release: () => {
        for (const run of held.splice(0)) {
          run();
        }
      },
      entered: (selector) => {
        const element = document.querySelector(selector);
        const mine = watched.filter((w) => w.target === element);
        return mine.length > 0 && mine.every((w) => w.fired);
      },
    };
    (window as unknown as { idleHold: IdleHold }).idleHold = hold;
  }, MOTION_RANGE);
}

/**
 * True once every motion-range observer of `selector`'s element has fired: the loaders it starts
 * (`loadGsapKit`, `loadHeroOrbScene`) have been called and are waiting for the held idle moment.
 */
export function motionRangeEntered(page: Page, selector: string): Promise<boolean> {
  return page.evaluate(
    (s) => (window as unknown as { idleHold: IdleHold }).idleHold.entered(s),
    selector,
  );
}

/** Runs every held idle callback: the loaders' wait for first paint ends now. */
export async function releaseIdle(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { idleHold: IdleHold }).idleHold.release());
}
