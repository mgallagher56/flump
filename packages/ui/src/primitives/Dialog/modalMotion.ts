/*
 * Kept in its own module, apart from Dialog.styles, so ConfirmDialog and Sheet can share the
 * timing without importing the Dialog's module: that import pulled the whole Dialog into every
 * page's first load (the invite page went over its script weight, 21 December 2026).
 */

/**
 * One timing for every modal (Dialog, Sheet, ConfirmDialog), applied under `_motionSafe` so
 * reduced motion shows and hides them at once. The scrim and the panel enter together over `slow`
 * and leave together over `base`. Each exit keyframe differs from its enter one, so Radix's
 * Presence keeps the closing modal mounted until it ends (owner A4, 20 December 2026: the scrim
 * had no animation and nothing animated on close, so a modal popped in and vanished).
 */
export const modalEnterTiming = {
  animationDuration: "slow",
  animationTimingFunction: "enter",
} as const;

export const modalExitTiming = {
  animationDuration: "base",
  animationTimingFunction: "exit",
  // Holds the last frame until Radix unmounts, so the panel never flashes back at the end.
  animationFillMode: "forwards",
} as const;

/** The scrim behind any modal: fades in on open and out on close. */
export const modalOverlayMotion = {
  ...modalEnterTiming,
  animationName: "fadeIn",
  _closed: { ...modalExitTiming, animationName: "fadeOut" },
} as const;
