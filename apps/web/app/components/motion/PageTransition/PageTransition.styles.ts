/** The classes React puts on the page that leaves and the page that arrives. */
export const PAGE_LEAVE = "page-leave";
export const PAGE_ARRIVE = "page-arrive";
/** The class of a figure carried from one page to the next (`SharedFigure`). */
export const PAGE_FIGURE = "page-figure";

const TIMING = {
  animationDuration: "token(durations.base)",
  animationTimingFunction: "token(easings.standard)",
};

/**
 * One page fades out as the next fades in, over `base` (STYLE-GUIDE 11.1). View transition layers
 * sit outside the page's own elements, so these are global rules (`panda.config.ts`); they are
 * keyed on classes that only `PageTransition` and `SharedFigure` hand to React.
 */
export const pageTransitionGlobalCss = {
  // The bars that stay on screen: each its own layer over the fading pages, as they are over the
  // page itself, and never faded. The top bar's marker slides in the live one.
  "header[data-top-bar]": { viewTransitionName: "top-bar" },
  "::view-transition-old(top-bar)": { display: "none" },
  "::view-transition-new(top-bar)": { animation: "none" },
  "::view-transition-old(root)": { ...TIMING },
  // The layers cover the page while they fade. A tap in that moment belongs to the new page.
  "::view-transition": { pointerEvents: "none" },
  [`::view-transition-old(.${PAGE_LEAVE})`]: { animationName: "fadeOut", ...TIMING },
  [`::view-transition-new(.${PAGE_ARRIVE})`]: { animationName: "fadeIn", ...TIMING },
  // The figure moves and grows in one piece: over the fading pages, and never seen twice.
  [`::view-transition-group(.${PAGE_FIGURE})`]: { zIndex: "1", ...TIMING },
  [`::view-transition-old(.${PAGE_FIGURE})`]: { ...TIMING },
  [`::view-transition-new(.${PAGE_FIGURE})`]: { ...TIMING },
};
