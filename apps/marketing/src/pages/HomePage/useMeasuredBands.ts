import { useEffect } from "react";
import type { RefObject } from "react";

/** How long a change must hold before the bands are measured again. */
const SETTLE_MS = 250;
/** The wait between bands where the browser has no `requestIdleCallback` (Safari). */
const FALLBACK_IDLE_MS = 50;
/** An idle turn is taken after this long even on a busy page. */
const IDLE_TIMEOUT_MS = 1000;

/** Set on the page's `main` once every band below the screen has its real height. */
const BANDS_MEASURED = "data-bands-measured";

/**
 * Gives each band its real height soon after the page loads. The bands skip layout until they near
 * the screen (`HomePage.styles.ts`), and until then each stands at a written reserve, which is only
 * right at the widths it was measured at: between them the page grew or shrank by up to hundreds of
 * pixels as it was read (23 December 2026). Here each band is laid out once, one to an idle turn so
 * the load never becomes one long task, then goes back to skipping. The browser remembers the size
 * (`contain-intrinsic-size: auto`), so the length is right at any width.
 *
 * Only bands wholly below the screen are measured: a change above it would move what is being read
 * in browsers without scroll anchoring. A new window width measures again, and so does the journey
 * going live or still (GSAP arriving late, "Reduce motion"), which changes its height by thousands
 * of pixels, on a short screen while it still skips layout.
 */
export function useMeasuredBands(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const main = root.current;
    // Without `content-visibility` every band is laid out from the start.
    if (!main || !window.CSS?.supports?.("content-visibility", "auto")) {
      return;
    }
    let run = 0;
    let settle: number | undefined;
    let width = window.innerWidth;
    let open: HTMLElement | undefined;

    const close = () => {
      open?.style.removeProperty("content-visibility");
      open?.style.removeProperty("contain");
      open = undefined;
    };

    const measure = async () => {
      run += 1;
      const mine = run;
      close();
      main.removeAttribute(BANDS_MEASURED);
      // Text set in the fallback font could wrap differently.
      await document.fonts?.ready;
      for (const band of Array.from(main.children)) {
        await idle();
        if (mine !== run) {
          return;
        }
        if (!(band instanceof HTMLElement) || band.getBoundingClientRect().top < innerHeight) {
          continue;
        }
        open = band;
        // A skipping band keeps its children's margins inside it. Hold it to that here too, or the
        // journey's last stop, which pulls the next band up, is measured 160px too tall.
        band.style.setProperty("contain", "layout style paint");
        band.style.setProperty("content-visibility", "visible");
        await settledHeight(band);
        if (mine !== run) {
          return;
        }
        close();
      }
      main.setAttribute(BANDS_MEASURED, "true");
    };

    const measureSoon = () => {
      // A run in progress would end by saying "measured" with the old height remembered.
      run += 1;
      close();
      main.removeAttribute(BANDS_MEASURED);
      window.clearTimeout(settle);
      settle = window.setTimeout(() => void measure(), SETTLE_MS);
    };

    const onResize = () => {
      // A phone's address bar changes the height alone, which wraps no text.
      if (window.innerWidth === width) {
        return;
      }
      width = window.innerWidth;
      measureSoon();
    };

    const live = new MutationObserver(measureSoon);
    live.observe(main, { subtree: true, attributeFilter: ["data-live"] });
    void measure();
    window.addEventListener("resize", onResize);
    return () => {
      run += 1;
      close();
      live.disconnect();
      window.clearTimeout(settle);
      window.removeEventListener("resize", onResize);
    };
  }, [root]);
}

function idle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => resolve(), { timeout: IDLE_TIMEOUT_MS });
    } else {
      window.setTimeout(resolve, FALLBACK_IDLE_MS);
    }
  });
}

/** Frames to wait for a band to hold its height, so one that keeps moving cannot hold up the rest. */
const MAX_FRAMES = 30;

/**
 * Waits until the height of `band` reads the same on two frames running. The browser remembers a size as the
 * frame is drawn, and the first frame after a band stops skipping can be drawn with old styles:
 * Chromium still gave the journey's stops the overlap they have while it is live, so its six stops
 * counted for nothing and the page was remembered 2,695px too short (23 December 2026).
 */
async function settledHeight(band: HTMLElement): Promise<void> {
  await frame();
  let height: number | undefined;
  for (let i = 0; i < MAX_FRAMES; i++) {
    await frame();
    const now = band.getBoundingClientRect().height;
    if (now === height) {
      return;
    }
    height = now;
  }
}

function frame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}
