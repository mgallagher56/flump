import { STORAGE_KEYS } from "@flump/product";

// Plain constants with no React or Panda imports, so the marketing Vite config can inline the
// script into index.html beside the theme script (see vite.config.ts), and the web app's root.tsx
// can render it in <head> beside THEME_INIT_SCRIPT, as packages/ui's themeScript does.

/**
 * localStorage key for the header's motion choice: "Reduce motion" on the marketing site
 * (UX-GUIDELINES MK14), "Pause motion" in the web app (AT1, G6). `reduce` while it is on, absent
 * otherwise. Storage is per origin, so each site keeps its own.
 */
export const MOTION_STORAGE_KEY = STORAGE_KEYS.motion;

/** The `<html>` attribute it sets: `REDUCE_MOTION_ATTRIBUTE` in `@repo/ui`'s reduced-motion hook. */
export const MOTION_ATTRIBUTE = "data-motion";

/**
 * Inline script for `<head>`, run beside the theme script: applies a stored motion choice to
 * `<html>` before first paint, so no motion starts (the app's orbs stay at rest) and no motion
 * library is requested. Without JavaScript it never runs and the system setting alone applies.
 */
export const MOTION_INIT_SCRIPT = `
  (function() {
    try {
      if (localStorage.getItem('${MOTION_STORAGE_KEY}') === 'reduce') {
        document.documentElement.setAttribute('${MOTION_ATTRIBUTE}', 'reduce');
      }
    } catch(e) {}
  })();
`;
