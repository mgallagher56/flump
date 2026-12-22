/**
 * One timing for everything that floats over the page from a trigger (popover, tooltip, menu, the
 * top bar's menus): in over `fast`, out over `fast`, applied under `_motionSafe`. As with
 * `modalMotion`, each exit keyframe has its own name, so Presence keeps the closing panel mounted
 * until it ends and unmounts it at once where nothing animates (reduced motion).
 */
const enter = { animationDuration: "fast", animationTimingFunction: "enter" } as const;

const exit = {
  animationDuration: "fast",
  animationTimingFunction: "exit",
  // Holds the last frame until it unmounts, so the panel never flashes back at the end.
  animationFillMode: "forwards",
} as const;

export const floatingFadeMotion = {
  ...enter,
  animationName: "fadeIn",
  _closed: { ...exit, animationName: "fadeOut" },
} as const;

/** Menus also grow from the corner nearest their button: set `transformOrigin` beside this. */
export const floatingMenuMotion = {
  ...enter,
  animationName: "scaleIn",
  _closed: { ...exit, animationName: "scaleOut" },
} as const;
