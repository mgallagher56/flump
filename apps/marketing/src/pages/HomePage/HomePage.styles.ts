import { cva } from "@repo/ui/styled-system/css";

/**
 * Below the hero, each band skips style and layout until it nears the viewport
 * (`content-visibility: auto`), so the first paint lays out the hero alone: the whole page's first
 * layout was the longest main-thread task on a throttled phone (ROLLOUT-PLAN M1 notes). Each band
 * reserves its own height at each width, measured on the production build with reduced motion at
 * 390, 768, 1000, 1100, 1280 and 1440px (27 Nov 2026, prototype 11 rebuild; the close re-measured
 * on 28 Nov 2026 for its card stack, 64 to 90rem taking the middle of 1100 and 1280; on the same day
 * the close grew 37px for its sign-in line and the journey shrank 68px, at every width but 768,
 * when its last stop lost the invite button; on 4 Dec 2026 the rough figures and security bands
 * grew by exactly their pictures' growth under W3, whose heights HomePage.test.tsx pins; later that day rough figures gained a fourth step and the pay rise tool gave way to "Try it with ballpark figures", both measured again), in
 * non-overlapping ranges cut at the bands' own layout changes (48, 60, 64, 75 and 90rem), and `auto` keeps the real
 * size once seen, so nothing shifts. The reserve is the band's content box: its padding adds to it,
 * so each value is the band's height less its own vertical padding (a border-box value made every
 * padded band arrive 96 to 128px shorter than reserved, and the page shrank as it was read). The journey reserves its still height (the plain list: reduced motion,
 * no JavaScript, paused); live, it pins each stop for a screen and a half and runs about 8,500px,
 * so its real size replaces the reserve as it nears the screen, below the viewport. The order
 * follows `HomePage.tsx`: features, journey, rough figures, the mobile app, try it, security, the pair, the close; the bands that have moved (11 Dec 2026) are keyed by id, so a move needs no renumbering. `useGsapMoment` refreshes ScrollTrigger when
 * a band's real size arrives.
 */
export const mainContent = cva({
  base: {
    flex: "1",
    _focus: { outline: "none" },
    "& > :not(:first-child)": { contentVisibility: "auto" },
    // Printing lays the whole page out at once: paint every band.
    "@media print": { "& > :not(:first-child)": { contentVisibility: "visible" } },
    "& > :nth-child(2)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 644px" },
      "@media (min-width: 48rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 622px" },
      "@media (min-width: 64rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 905px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 965px" },
    },
    "& > :nth-child(3)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 4676px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": {
        containIntrinsicSize: "auto 4596px",
      },
      "@media (min-width: 60rem) and (max-width: 89.99rem)": {
        containIntrinsicSize: "auto 3277px",
      },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 3418px" },
    },
    // Rough figures (4 Dec 2026, "Start in minutes"): four steps since the owner added "Add detail
    // when you're ready", so the steps, not the calendar page, set the band's height at every
    // width. The step bodies are worded so that no line sits within 4% of a wrap at 390, 768,
    // 1000, 1280 or 1440px (a body a word short of wrapping put CI's 390px page 25px out). Measured
    // on the production build with reduced motion: 945.5px at 390, 810.3px at 768, 559.9px at
    // 1000 and 509.9px at 1100 (the middle, 535, between them), 531.9px at 1280 and 1440.
    "& > :nth-child(4)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 946px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": { containIntrinsicSize: "auto 810px" },
      "@media (min-width: 60rem) and (max-width: 74.99rem)": { containIntrinsicSize: "auto 535px" },
      "@media (min-width: 75rem)": { containIntrinsicSize: "auto 532px" },
    },
    // The mobile app (9 Dec 2026; the real app in a phone, 11 Dec 2026): stacked below 48rem, the
    // phone beside the words from there. Content height (less the band's padding), measured on the
    // production build in CI's Chromium (the Playwright image of apps/e2e/visual/visual.Dockerfile):
    // 1154.0px at 390, 684.6 to 698.0 from 768 to 1023, 698.0 to 722.9 from 1024 to 1439 (713.4 at
    // 1280), 723.0 at 1440.
    "& > #mobile-app": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 1154px" },
      "@media (min-width: 48rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 692px" },
      "@media (min-width: 64rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 713px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 723px" },
    },
    // "Try it with ballpark figures" (4 Dec 2026, in place of the pay rise tool): the five fields
    // stack below 60rem, then sit in one row whose hints wrap less as the page widens. Measured on
    // the production build with reduced motion: 1461.3px at 390, 841.2px at 768, 687.8px at 1000,
    // 668.0px at 1100 and 669.2px at 1280 and 1440. Later on 4 Dec 2026 investments joined the
    // first field and left the second field's hint, which no longer wraps at 390: 1440.3px there.
    "& > #where-you-stand": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 1440px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": { containIntrinsicSize: "auto 841px" },
      "@media (min-width: 60rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 688px" },
      "@media (min-width: 64rem)": { containIntrinsicSize: "auto 669px" },
    },
    // Security (W3, 4 Dec 2026): main's reserve plus the picture's own growth. The security
    // picture went from 300x210 to 300x212, drawn 280px wide at every width (+2 * 280/300 =
    // +1.87px: 462 to 464, 260 to 262, 284 to 286). Measured on the production build at 390px:
    // 463.8px.
    "& > #security": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 464px" },
      "@media (min-width: 48rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 262px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 286px" },
    },
    "& > :nth-child(8)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 1412px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": {
        containIntrinsicSize: "auto 1191px",
      },
      "@media (min-width: 60rem) and (max-width: 63.99rem)": {
        containIntrinsicSize: "auto 1134px",
      },
      "@media (min-width: 64rem) and (max-width: 74.99rem)": {
        containIntrinsicSize: "auto 1114px",
      },
      "@media (min-width: 75rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 764px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 821px" },
    },
    "& > :nth-child(9)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 449px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": { containIntrinsicSize: "auto 462px" },
      "@media (min-width: 60rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 474px" },
      "@media (min-width: 64rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 494px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 511px" },
    },
  },
});

/**
 * More detail and the questions (prototype 11): stacked, each on its own tone, then from 75rem
 * side by side on one card band. The pair sits in one centred column, wider than a single band and
 * never edge to edge, with a clear gutter between the two lists; the outer gutters belong to the
 * bands, so each band's bubbles reach the page's edge. From 90rem the headings step up with the
 * page. Each half keeps its own heading and stop.
 */
export const pairBands = cva({
  base: {
    "@media (min-width: 75rem)": {
      "--pair-max": "clamp(72rem, 64rem + 14vw, 100rem)",
      "--pair-gutter": "max(token(spacing.6), calc((100vw - var(--pair-max)) / 2))",
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
      columnGap: "clamp(40px, 4vw, 96px)",
      backgroundColor: "surface.card",
      "& > section": { backgroundColor: "transparent", px: "0" },
      "& > section:first-child": { pl: "var(--pair-gutter)" },
      "& > section:last-child": { pr: "var(--pair-gutter)" },
      "& > section > div": { maxWidth: "none", px: "0" },
    },
    "@media (min-width: 90rem)": { "& > section h2": { fontSize: "4xl" } },
  },
});
