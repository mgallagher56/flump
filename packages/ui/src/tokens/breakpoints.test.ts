import { describe, expect, it } from "vite-plus/test";
import { isCondition } from "../../styled-system/css/conditions";
import { sharedConditions } from "./breakpoints";

describe("shared conditions", () => {
  it("each name stands for exactly the query or selector that was written out before", () => {
    expect(sharedConditions).toEqual({
      shortViewport:
        "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)",
      veryWide: "@media screen and (min-width: 112.5rem)",
      wideSetUp: "@media (min-width: 70rem)",
      wideTerms: "@media (min-width: 62rem)",
      largeTextTopBar: "@container top-bar (max-width: 40rem)",
      plusTagNarrow: "@container top-bar (max-width: 20.99rem)",
      plusTagFull:
        "@media screen and (min-width: 72rem) and (max-width: 74.998rem), screen and (min-width: 84rem) and (max-width: 95.998rem)",
      largeTextBottomBar: "@container bottom-bar (max-width: 19.49rem)",
      canHover: "@media (hover: hover)",
      mouseWithMotion:
        "@media screen and (forced-colors: none) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
      motionNotPaused: "html:not([data-motion=reduce]) &",
      inText: "p &, label &, span > &, figcaption &, blockquote &",
      homeThreeColumns: "@container sections (min-width: 88rem)",
      homeTwoCharts: "@container sections (min-width: 58.5rem)",
      homeWideCard: {
        "@container sections (min-width: 29rem)": { "[data-wide] &": "@slot" },
      },
      inList: "li:has(+ li) > &, li + li > &",
      nativeDisabled: "&:is(:disabled, [disabled])",
      touchedOrHovered: "&&:is(:hover, [data-hover], :active, [data-active])",
      stampOpen: "&&[data-state='open'] > svg",
      heroInfoStamp: "& [data-hero-info] button > svg",
      wholeFigure: "&& *:not([data-figure-aside], [data-figure-aside] *)",
      glyphLines: "& path, & polyline",
      controlsInside: "& :is(input, button, select, a)",
    });
  });

  it("Panda knows every name, so none becomes a class with no rule", () => {
    for (const name of Object.keys(sharedConditions)) {
      expect(isCondition(`_${name}`), name).toBe(true);
    }
    expect(isCondition("_notAName")).toBe(false);
  });
});
