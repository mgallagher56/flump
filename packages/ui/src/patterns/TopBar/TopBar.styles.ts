import { cva } from "../../../styled-system/css";

/**
 * The bar is narrower than 17rem: a phone at large text (375px at 200% text is about 11.7rem; a
 * 320px phone at default text is 20rem). A container query on the bar in rem, so it follows the
 * root font size (browser text zoom), which an em media query never sees (phone sweep 4). Not a
 * nav breakpoint: the nav still switches only on the shared nav conditions.
 */
const CRAMPED_BAR = "@container top-bar (max-width: 17rem)";

export const topBarRoot = cva({
  base: {
    position: "sticky",
    top: "0",
    zIndex: "header",
    width: "100%",
    // Midnight and Mint: an off-white bar on the mint canvas in light (a dark bar read as too dark),
    // the charcoal canvas in dark, as in the PageApp mock-up.
    backgroundColor: {
      base: "color-mix(in srgb, token(colors.surface.card) 92%, transparent)",
      _dark: "color-mix(in srgb, token(colors.surface.canvas) 88%, transparent)",
      _systemDark: "color-mix(in srgb, token(colors.surface.canvas) 88%, transparent)",
    },
    backdropFilter: "blur(14px)",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border",
    // Clear the notch and the rounded corners on a phone held sideways (phone audit P15). With
    // `viewport-fit=cover` these are zero wherever the screen has no cut-outs.
    paddingTop: "env(safe-area-inset-top)",
    // The side insets, or a hair that follows the root font size (0 at default text, 1px at
    // 200%): Chrome re-checks a container query only when the container's size changes, so a
    // text-size change after load then re-checks CRAMPED_BAR.
    paddingLeft: "max(env(safe-area-inset-left), calc(0.0625rem - 1px))",
    paddingRight: "max(env(safe-area-inset-right), calc(0.0625rem - 1px))",
    containerType: "inline-size",
    containerName: "top-bar",
  },
});

/**
 * For a lower-priority action (a sign-in or sign-up button) that the menu also offers: it leaves
 * the bar when the bar is cramped, so a phone at large text shows only the logo, the theme button
 * and the menu button.
 */
export const topBarOptionalAction = cva({
  base: { [CRAMPED_BAR]: { display: "none" } },
});

export const topBarInner = cva({
  base: {
    display: "flex",
    alignItems: "center",
    // Tablets (navInline up to navWide) get the compact bar: a bar that shows its links there
    // (`linksFrom="inline"`) still fits at 768px. From navWide 16px, not 20: with 6px between the
    // links the web bar at 1280px (Flump name, three-way theme switch, labelled actions) needs it.
    gap: { base: "3", _navWide: "4" },
    // The floor is the px touch size, not a rem step, so at large text the bar does not grow past
    // its content (P19). The 50px logo and the padding set the height at every width.
    minHeight: "touch",
    py: "2",
    maxWidth: "1536px",
    marginX: "auto",
  },
  variants: {
    controls: {
      standard: { px: { base: "4", _navInline: "6", _navWide: "10" } },
      many: {
        px: { base: "4", _navInline: "6", _navSpacious: "10" },
        gap: { base: "1", _navInline: "3", _navWide: "4" },
      },
    },
  },
  defaultVariants: { controls: "standard" },
});

export const topBarLogo = cva({
  base: { display: "inline-flex", alignItems: "center", flexShrink: 0 },
});

export const topBarMenuButton = cva({
  // A 44px touch target (sizes.touch), only below the nav breakpoint.
  base: { display: "inline-flex", minW: "touch", minH: "touch" },
  variants: {
    below: {
      inline: { _navInline: { display: "none" } },
      wide: { _navWide: { display: "none" } },
    },
    side: {
      // Its glyph, not its 44px target, lines up with the page's edge.
      start: { marginInlineStart: "-10px", flexShrink: 0 },
      end: {},
    },
  },
  defaultVariants: { below: "inline", side: "end" },
});

export const topBarNav = cva({
  base: {
    display: { base: "none", _navInline: "block" },
    flex: "1",
    minWidth: 0,
    marginLeft: { base: "3", _navInline: "1", _navWide: "2" },
  },
  variants: {
    // Where the inline links start: `wide` keeps them in the menu on tablets too (P72).
    from: {
      inline: {},
      wide: { display: { base: "none", _navInline: "none", _navWide: "block" } },
    },
  },
  defaultVariants: { from: "inline" },
});

export const topBarList = cva({
  base: {
    // The marker (a link's `::before`) stacks inside the list: over the bar, under every link's
    // words. The z-index keeps an open flyout over the actions beside the list.
    position: "relative",
    zIndex: "1",
    display: "flex",
    alignItems: "center",
    // The links' own padding spaces their words; the gap keeps one link's hover fill clear of the
    // current link's fill beside it (owner, 18 Dec 2026: 2px read as touching). Both sites show
    // links only from navWide, so the gap no longer gives way to fit 768px (see topBarInner for
    // what keeps the web bar fitting at 1280px).
    gap: "1.5",
    flexWrap: "nowrap",
    listStyle: "none",
    padding: "0",
    margin: "0",
  },
});

export const topBarNavItem = cva({
  base: {
    position: "relative",
    flexShrink: 0,
  },
  variants: {
    // Lower-priority links: in the menu on tablets, inline from navWide.
    wideOnly: { true: { display: "none", _navWide: { display: "list-item" } }, false: {} },
    // Bridges the gap down to an open flyout, so a slow pointer crossing it stays on the group.
    open: {
      true: {
        _after: {
          content: '""',
          position: "absolute",
          top: "100%",
          insetInline: "0",
          height: "2",
        },
      },
    },
  },
  defaultVariants: { wideOnly: false },
});

export const topBarLink = cva({
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "2",
    minH: "8",
    // The same room each side at every width, so text never sits close to the fill's edge (owner
    // report). Bars that would not fit move links into the menu (`wideOnly`), not this padding.
    px: "3",
    borderRadius: "full",
    // Text-only links at every width, on both sites: icons pushed the web bar past 1024px and
    // added nothing the words do not say (the drawer and bottom bar keep their icons).
    "& > svg": { display: "none" },
    backgroundColor: "transparent",
    borderWidth: "0",
    color: "text.secondary",
    textStyle: "label.md",
    fontWeight: "semibold",
    whiteSpace: "nowrap",
    textDecoration: "none",
    cursor: "pointer",
    _motionSafe: {
      transitionProperty: "background-color, color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _hover: { backgroundColor: "surface.sunken", color: "text.primary" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    // The current page's pill is its own layer behind the words, so the web app can slide it from
    // link to link (`useSlidingMarker` in its Header).
    '&[aria-current="page"]': {
      color: "primary",
      "&, &:hover": { backgroundColor: "transparent" },
    },
    _before: {
      position: "absolute",
      inset: "0",
      zIndex: "-1",
      borderRadius: "inherit",
      backgroundColor: "primary.subtle",
    },
    '&[aria-current="page"]::before': { content: '""' },
  },
});

export const topBarBadge = cva({
  base: {
    textStyle: "label.sm",
    fontVariantNumeric: "tabular-nums",
    color: "text.secondary",
    backgroundColor: "surface.sunken",
    borderRadius: "full",
    px: "2",
  },
});

export const topBarFlyout = cva({
  base: {
    position: "absolute",
    top: "100%",
    left: "0",
    mt: "2",
    minWidth: "260px",
    zIndex: "dropdown",
    display: "flex",
    flexDirection: "column",
    gap: "1",
    padding: "2",
    backgroundColor: "surface.overlay",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    borderRadius: "card",
    boxShadow: "overlay",
    // The bar is sticky, so a flyout taller than the screen below it could never be scrolled into
    // view (a tablet in landscape, about 560px tall): it scrolls itself instead.
    maxHeight: "calc(100dvh - 5rem)",
    overflowY: "auto",
    overscrollBehavior: "contain",
  },
});

/**
 * A flyout link set apart from the links before it (`dividerBefore`): a little more space above,
 * and a thin rule in that space, inset to the links' own padding.
 */
export const topBarFlyoutDivided = cva({
  base: {
    position: "relative",
    mt: "3",
    _before: {
      content: '""',
      position: "absolute",
      left: "3",
      right: "3",
      top: "-2",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border",
    },
  },
});

export const topBarFlyoutLink = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "3",
    padding: "2",
    px: "3",
    borderRadius: "control",
    color: "text.primary",
    textDecoration: "none",
    _hover: { backgroundColor: "surface.sunken" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
    },
    '&[aria-current="page"]': { backgroundColor: "primary.subtle", color: "primary" },
  },
});

export const topBarFlyoutText = cva({
  base: { display: "flex", flexDirection: "column", gap: "0.5" },
});

export const topBarFlyoutLabel = cva({
  base: { textStyle: "label.md", fontWeight: "semibold" },
});

/** A flyout link's label with its tag ("Coming soon") on the same line. */
export const topBarFlyoutLabelRow = cva({
  base: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2" },
});

export const topBarFlyoutDescription = cva({
  base: { textStyle: "body.sm", color: "text.secondary" },
});

export const topBarActions = cva({
  base: {
    display: "flex",
    alignItems: "center",
    marginLeft: "auto",
    flexShrink: 0,
  },
  variants: {
    controls: {
      standard: { gap: "3" },
      // On a phone four controls and the logo share the row: 4px apart, a signed-out visitor's bar
      // (Pause motion, theme, "Sign in", menu) fits from 320px. Each control has its own 44px target.
      // Every nav group is inline from navWide, so the controls sit closer until navSpacious, and
      // closer still on a touch screen, where each one is 44px wide.
      many: {
        gap: { base: "1", _navInline: "3", _navWide: "2", _navWideTouch: "1", _navSpacious: "3" },
      },
    },
  },
  defaultVariants: { controls: "standard" },
});

export const topBarInlineActions = cva({
  base: { display: { base: "none", _navInline: "flex" }, alignItems: "center", gap: "3" },
});

/** The group button's chevron: says "opens a menu" at every width; turns when open. */
export const topBarChevron = cva({
  base: {
    display: "inline-flex",
    marginLeft: "-1",
    opacity: 0.75,
    _motionSafe: {
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
  },
  variants: { open: { true: { transform: "rotate(180deg)" }, false: {} } },
  defaultVariants: { open: false },
});
