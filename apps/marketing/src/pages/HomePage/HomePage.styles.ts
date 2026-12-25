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
 * grew by exactly their pictures' growth under W3, whose heights HomePage.test.tsx pins; later that day rough figures gained a fourth step and the pay rise tool gave way to "Try it with ballpark figures", both measured again; on 16 Dec 2026 the two merged into Start in minutes, measured again), in
 * non-overlapping ranges cut at the bands' own layout changes (48, 60, 64, 75 and 90rem), and `auto` keeps the real
 * size once seen, so nothing shifts. The reserve is the band's content box: its padding adds to it,
 * so each value is the band's height less its own vertical padding (a border-box value made every
 * padded band arrive 96 to 128px shorter than reserved, and the page shrank as it was read). The journey reserves its still height (the plain list: reduced motion,
 * no JavaScript, paused); live, it pins each stop for a screen and a half and runs about 8,500px,
 * so its real size replaces the reserve as it nears the screen, below the viewport. The order
 * follows `HomePage.tsx`: features, journey, Start in minutes, the mobile app, security, the pair, the close; every band but the first two, the journey and the pair is keyed by id, so a move needs no renumbering. `useGsapMoment` refreshes ScrollTrigger when
 * a band's real size arrives.
 *
 * These reserves are a first guess, right only at the widths above. Soon after load
 * `useMeasuredBands` lays each band out once so the browser remembers its real height, at any width
 * (23 Dec 2026), so do not add ranges here to chase a width in between.
 */
export const mainContent = cva({
  base: {
    flex: "1",
    _focus: { outline: "none" },
    "& > :not(:first-child)": { contentVisibility: "auto" },
    // Printing lays the whole page out at once: paint every band.
    "@media print": { "& > :not(:first-child)": { contentVisibility: "visible" } },
    // The five areas: the clearer area leads (owner, 20 Dec 2026) wrap to one more line at 1440,
    // +27.0 on main's 965.2 there (no change at 390, 768, 960 or 1280). 24 Dec 2026: the tiles lost
    // their "Coming soon" tags and some words, measured at 640.4, 616, 930 and 988.2.
    "& > :nth-child(2)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 640px" },
      "@media (min-width: 48rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 616px" },
      "@media (min-width: 64rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 930px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 988px" },
    },
    // The journey: +48px at every width (+49.8 at 390, +47.6 from 768) for the accounts stop's
    // two group panels (owner feedback, 20 Dec 2026), measured against main with reduced motion.
    // Then the shorter area facts (same day): -101.4 at 390, -74.3 at 768, 0 at 1000, -5.7 at
    // 1280 and 1440 (the 60rem range keeps its reserve, between the two).
    "& > :nth-child(3)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 4673px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": {
        containIntrinsicSize: "auto 4597px",
      },
      "@media (min-width: 60rem) and (max-width: 89.99rem)": {
        containIntrinsicSize: "auto 3325px",
      },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 3460px" },
    },
    // Start in minutes (16 Dec 2026, owner): the four steps with "Try it with ballpark figures"
    // merged in, the five fields in the first step and the three figures in the second, and no
    // calendar page. The fields and figures set the band's height at every width: one field to a
    // line below 48rem (more as a phone widens past 390px, so the band shortens), two groups side
    // by side from 60rem, larger step titles from 80rem (xl) and step bodies from 96rem (2xl).
    // Reserves after the yearly salary and its estimate notice came in (owner, 20 Dec 2026): main's
    // reserve plus the band's growth, measured with reduced motion and every band laid out, on main
    // and on this change side by side: +186.0 at 390, +81.0 at 768, +82.4 from 960 to 1000, +81.0
    // from 1024 (1280, 1440 and 1600 alike). 22 Dec 2026: the estimate notice lost its icon and so
    // a line, -21.0 at 390 and -24.0 from 1024 (no change from 768 to 1023). 23 Dec 2026: the intro
    // line fits on one line from 52rem in every browser, -28.8 there (`startSubtitle`). 24 Dec 2026: the
    // intro is a line shorter at 390, -26.
    "& > #start": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 2070px" },
      "@media (min-width: 48rem) and (max-width: 51.99rem)": {
        containIntrinsicSize: "auto 1257px",
      },
      "@media (min-width: 52rem) and (max-width: 59.99rem)": {
        containIntrinsicSize: "auto 1228px",
      },
      "@media (min-width: 60rem) and (max-width: 63.99rem)": {
        containIntrinsicSize: "auto 1074px",
      },
      "@media (min-width: 64rem) and (max-width: 79.99rem)": {
        containIntrinsicSize: "auto 1032px",
      },
      "@media (min-width: 80rem) and (max-width: 95.99rem)": {
        containIntrinsicSize: "auto 1053px",
      },
      "@media (min-width: 96rem)": { containIntrinsicSize: "auto 1104px" },
    },
    // The mobile app (9 Dec 2026; the real app in a phone, 11 Dec 2026): stacked below 48rem, the
    // phone beside the words from there. Content height (less the band's padding), measured on the
    // production build in CI's Chromium (the Playwright image of apps/e2e/visual/visual.Dockerfile):
    // 1154.0px at 390, 684.6 to 698.0 from 768 to 1023, 698.0 to 722.9 from 1024 to 1439 (713.4 at
    // 1280), 723.0 at 1440. 20 Dec 2026: the trademark credit moved to the footer, 1052.0 at 390
    // (the phone, not the words, sets the height from 768). The home line (owner, 20 Dec 2026, "Less
    // fog, wherever you go") is a line shorter at 390: -25.6, 1026.
    "& > #mobile-app": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 1026px" },
      "@media (min-width: 48rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 692px" },
      "@media (min-width: 64rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 713px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 723px" },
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
    // More detail and the questions (the pair), seventh since "Try it" merged into Start in minutes.
    // 24 Dec 2026: each More detail card gained a picture and longer words, measured at 1747.2 at 390,
    // 1525.7 at 768, 1488.7 at 960, 1469.5 at 1024, 1052.5 at 1280 and 1156.2 at 1440.
    "& > :nth-child(7)": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 1747px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": {
        containIntrinsicSize: "auto 1525px",
      },
      "@media (min-width: 60rem) and (max-width: 63.99rem)": {
        containIntrinsicSize: "auto 1489px",
      },
      "@media (min-width: 64rem) and (max-width: 74.99rem)": {
        containIntrinsicSize: "auto 1469px",
      },
      "@media (min-width: 75rem) and (max-width: 89.99rem)": {
        containIntrinsicSize: "auto 1052px",
      },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 1156px" },
    },
    // The close, keyed by its id (16 Dec 2026), was ninth. 23 Dec 2026: shorter since "Get started"
    // is the one thing to press, 440.6 at 390 and 464.2 at 1280 (measured with reduced motion).
    "& > #get-started": {
      "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 441px" },
      "@media (min-width: 48rem) and (max-width: 59.99rem)": { containIntrinsicSize: "auto 425px" },
      "@media (min-width: 60rem) and (max-width: 63.99rem)": { containIntrinsicSize: "auto 435px" },
      "@media (min-width: 64rem) and (max-width: 89.99rem)": { containIntrinsicSize: "auto 464px" },
      "@media (min-width: 90rem)": { containIntrinsicSize: "auto 474px" },
    },
  },
  variants: {
    // The close with "Look around with an example" too: a line of words under one row of buttons,
    // +37 from 768, and a second row on a phone, +126 (measured with reduced motion, 25 Dec 2026).
    example: {
      true: {
        "& > #get-started": {
          "@media (max-width: 47.99rem)": { containIntrinsicSize: "auto 567px" },
          "@media (min-width: 48rem) and (max-width: 59.99rem)": {
            containIntrinsicSize: "auto 462px",
          },
          "@media (min-width: 60rem) and (max-width: 63.99rem)": {
            containIntrinsicSize: "auto 472px",
          },
          "@media (min-width: 64rem) and (max-width: 89.99rem)": {
            containIntrinsicSize: "auto 501px",
          },
          "@media (min-width: 90rem)": { containIntrinsicSize: "auto 511px" },
        },
      },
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
