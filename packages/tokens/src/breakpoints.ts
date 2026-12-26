/**
 * Width at which the top navigation switches from the menu button and drawer to inline links.
 * Equal to Panda's `md` breakpoint (48rem = 768px): phones get the menu button, the drawer and (in
 * the app) the bottom bar; tablets and up get the desktop navigation (owner ruling 2026-11-14).
 * Both the marketing site and the web app take the switch from here: in styles through the
 * `navInline` / `navCollapsed` conditions declared in `panda.preset.ts` (use them as `_navInline` /
 * `_navCollapsed`), and in script through `NAV_INLINE_MEDIA_QUERY`. Never hardcode the pixel value
 * or pick another breakpoint for the nav.
 */
export const NAV_BREAKPOINT = "48rem";

/**
 * Width from which the inline navigation has room for its full form (link icons, the three-way
 * theme switch). Both sites show their inline links only from here: between `NAV_BREAKPOINT` and
 * this width (tablets) the bar has the menu button alone, so there is one menu. Equal to Panda's `lg` (64rem = 1024px). Use it through the
 * `navWide` condition (`_navWide`), never a raw `lg` in the header.
 */
export const NAV_WIDE_BREAKPOINT = "64rem";

/**
 * Width from which the web app's top bar has room for every group inline beside its widest
 * controls: the Pause motion button's label and the three-way theme switch. Between
 * `NAV_WIDE_BREAKPOINT` and this width the groups take the room, so the Pause motion button shows
 * its icon only and the theme switch is the one 44px button. 84rem (1344px): at 80rem (1280px) the
 * groups no longer had room once Pay became Income (owner, 20 December 2026), 22px short with the
 * Self Assessment menu, the wide controls and the Flump name. Use it through the `navRoomy`
 * condition (`_navRoomy`).
 */
export const NAV_ROOMY_BREAKPOINT = "84rem";

/**
 * Width from which the web app's top bar also has room for the Add button's label, the full side
 * padding and the full space between its controls (90rem, 1440px). At 84rem the wide controls and
 * the label together ran the last nav group under them. Use it through the `navSpacious` condition
 * (`_navSpacious`).
 */
export const NAV_SPACIOUS_BREAKPOINT = "90rem";

/** Media query that matches when the inline top navigation is shown. */
export const NAV_INLINE_MEDIA_QUERY = `(min-width: ${NAV_BREAKPOINT})`;

/** Panda conditions for the nav switch; spread into the preset's `conditions.extend`. */
export const navConditions = {
  navInline: `@media screen and (min-width: ${NAV_BREAKPOINT})`,
  navCollapsed: `@media screen and (max-width: calc(${NAV_BREAKPOINT} - 0.02px))`,
  navWide: `@media screen and (min-width: ${NAV_WIDE_BREAKPOINT})`,
  // Tablets, `navInline` up to `navWide`: where the web app keeps its menu beside the page.
  navSide: `@media screen and (min-width: ${NAV_BREAKPOINT}) and (max-width: calc(${NAV_WIDE_BREAKPOINT} - 0.02px))`,
  // The side menu and what is in it, collapsed to icons (`SIDE_MENU_INIT_SCRIPT` puts the attribute
  // on <html> before first paint). Not the signed-out drawer, which draws the same rows.
  menuRail: "html[data-side-menu-rail] [data-side-menu-place] &",
  // A page beside the open side menu there: about 480px, under two thirds of the window, so its
  // columns follow a phone's layout. Collapsed to icons the menu leaves it room (`SideMenu`).
  besideMenu: {
    [`@media screen and (min-width: ${NAV_BREAKPOINT}) and (max-width: calc(${NAV_WIDE_BREAKPOINT} - 0.02px))`]:
      { "html:not([data-side-menu-rail]) [data-side-menu-place] ~ * &": "@slot" },
  },
  // Where that page is also narrower than a 640px window's: from 56rem (896px) up it has
  // about the room of one, so a figure strip keeps its single row (docs/agents/ui-laws.md, Single-Row KPI Strip).
  besideMenuNarrow: {
    [`@media screen and (min-width: ${NAV_BREAKPOINT}) and (max-width: calc(56rem - 0.02px))`]: {
      "html:not([data-side-menu-rail]) [data-side-menu-place] ~ * &": "@slot",
    },
  },
  navTight: `@media screen and (min-width: ${NAV_WIDE_BREAKPOINT}) and (max-width: calc(70rem - 0.02px))`,
  navRoomy: `@media screen and (min-width: ${NAV_ROOMY_BREAKPOINT})`,
  navSpacious: `@media screen and (min-width: ${NAV_SPACIOUS_BREAKPOINT})`,
  // Between `navWide` and `navSpacious` on a touch screen, where every control is 44px wide.
  navWideTouch: `@media screen and (min-width: ${NAV_WIDE_BREAKPOINT}) and (max-width: calc(${NAV_SPACIOUS_BREAKPOINT} - 0.02px)) and (pointer: coarse)`,
} as const;

/**
 * Screens and states that styles in several places, or many rules in one, answer to. By name, the
 * query is not written out again in every class name, in a stylesheet every page loads.
 */
export const sharedConditions = {
  /** A phone on its side. */
  shortViewport:
    "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)",
  veryWide: "@media screen and (min-width: 112.5rem)",
  wideSetUp: "@media (min-width: 70rem)",
  wideTerms: "@media (min-width: 62rem)",
  largeTextTopBar: "@container top-bar (max-width: 40rem)",
  /** Where the Plus tag by the logo has no room: the narrowest phones, and a bar its menu fills. */
  plusTagNarrow: "@container top-bar (max-width: 20.99rem)",
  plusTagFull:
    "@media screen and (min-width: 72rem) and (max-width: 74.998rem), screen and (min-width: 84rem) and (max-width: 95.998rem)",
  largeTextBottomBar: "@container bottom-bar (max-width: 19.49rem)",
  /** Where a card can answer the pointer: a mouse, with neither forced colours nor reduced motion. */
  mouseWithMotion:
    "@media screen and (forced-colors: none) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  motionNotPaused: "html:not([data-motion=reduce]) &",
  inText: "p &, label &, span > &, figcaption &, blockquote &",
  inList: "li:has(+ li) > &, li + li > &",
  nativeDisabled: "&:is(:disabled, [disabled])",
  canHover: "@media (hover: hover)",
  /** The stamp of an info button whose panel is open. */
  stampOpen: "&&[data-state='open'] > svg",
  heroInfoStamp: "& [data-hero-info] button > svg",
  /** A card's figure and all of its parts, but not the small print beside it. */
  wholeFigure: "&& *:not([data-figure-aside], [data-figure-aside] *)",
  glyphLines: "& path, & polyline",
  controlsInside: "& :is(input, button, select, a)",
  /** Home's cards and charts: room for two charts side by side, and for three columns. */
  homeTwoCharts: "@container sections (min-width: 58.5rem)",
  homeThreeColumns: "@container sections (min-width: 88rem)",
  /** A card across the whole of a narrow Home, where its graph has room beside its figure. */
  homeWideCard: { "@container sections (min-width: 29rem)": { "[data-wide] &": "@slot" } },
  touchedOrHovered: "&&:is(:hover, [data-hover], :active, [data-active])",
} as const;
