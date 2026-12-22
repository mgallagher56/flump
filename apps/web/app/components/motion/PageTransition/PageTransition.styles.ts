/** The classes React puts on the page that leaves and the page that arrives. */
export const PAGE_LEAVE = "page-leave";
export const PAGE_ARRIVE = "page-arrive";
/** The class of a figure carried from one page to the next (`SharedFigure`). */
export const PAGE_FIGURE = "page-figure";

/** The class of a layer that stays over the page: the bars, the add button, the toasts. */
const PAGE_BAR = "page-bar";
const bar = (name: string) => ({ viewTransitionName: name, viewTransitionClass: PAGE_BAR });

/**
 * One page fades out as the next fades in, over `base` (STYLE-GUIDE 11.1). View transition layers
 * sit outside the page's own elements, so these are global rules (`panda.config.ts`); they are
 * keyed on classes that only `PageTransition` and `SharedFigure` hand to React.
 */
export const pageTransitionGlobalCss = {
  // What stays on screen: each its own layer, live, over the fading pages and a carried figure as
  // it is over the page itself. The top bar's marker slides in the live one.
  "header[data-top-bar]": bar("top-bar"),
  "[data-bottom-bar]": bar("bottom-bar"),
  "[data-quick-actions]": bar("quick-actions"),
  "[data-toasts]": bar("toasts"),
  [`::view-transition-group(.${PAGE_BAR})`]: { zIndex: "2" },
  [`::view-transition-old(.${PAGE_BAR})`]: { display: "none" },
  [`::view-transition-new(.${PAGE_BAR})`]: { animation: "none" },
  // The layers cover the page while they fade. A tap in that moment belongs to the new page.
  "::view-transition": { pointerEvents: "none" },
  "::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*)": {
    animationDuration: "token(durations.base)",
    animationTimingFunction: "token(easings.standard)",
  },
  [`::view-transition-old(.${PAGE_LEAVE})`]: { animationName: "fadeOut" },
  [`::view-transition-new(.${PAGE_ARRIVE})`]: { animationName: "fadeIn" },
  // The figure moves and grows in one piece, over the fading pages.
  [`::view-transition-group(.${PAGE_FIGURE})`]: { zIndex: "1" },
};
