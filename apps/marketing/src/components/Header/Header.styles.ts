import { cva } from "@repo/ui/styled-system/css";

/**
 * The bar's column is the bands' own (72rem inside a 16px gutter), as the footer's is, so the logo,
 * the page and the footer share one left edge at every width (design review, 22 Dec 2026).
 */
export const headerColumn = cva({
  base: {
    "& > div": { maxWidth: "calc(token(sizes.6xl) + 2 * token(spacing.4))", px: "4" },
    // Opened from the phone app: no way on to the prices (utils/appView.ts).
    "html[data-app-view] &": { display: "none" },
  },
});

/**
 * Sign in / CTA group in the top bar. Header.tsx adds `topBarOptionalAction`, so on a cramped bar
 * (a phone at large text) it goes; Sign in stays in the menu.
 */
export const headerAuth = cva({
  base: { display: "flex", alignItems: "center", gap: { base: "1", sm: "2" } },
});

/** Compact top-bar buttons: tighter padding and text on the smallest screens. */
export const headerButton = cva({
  base: {
    px: { base: "1.5", sm: "4" },
    fontSize: { base: "xs", sm: "sm" },
    textDecoration: "none",
  },
});

/** Label variants that swap at `sm` (full label from sm up, short label below). */
export const fullLabel = cva({ base: { display: { base: "none", sm: "inline" } } });
export const shortLabel = cva({
  base: {
    display: { base: "inline", sm: "none" },
    marginInline: "clamp(-8px, calc(100vw - 330px), 0px)",
  },
});

/** Drawer link: label left, helper text right. */
/** The drawer's Features link set apart from the links before it (`dividerBefore`), as in the flyout. */
export const drawerDivided = cva({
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

export const drawerLinkRow = cva({ base: { justifyContent: "space-between" } });

export const drawerLinkLabel = cva({
  base: { display: "inline-flex", alignItems: "center", gap: "1.5" },
});

/** One line at every width, so every row is the same height at 320px (P71). */
export const drawerLinkHint = cva({
  base: { textStyle: "label.sm", fontWeight: "normal", color: "text.muted", whiteSpace: "nowrap" },
});

/** The store badges at the bottom of the drawer. */
export const drawerStores = cva({
  base: { display: "flex", flexDirection: "column", gap: "2.5" },
});

/** Sign in at the top of the phone menu, with room before the Features group. */
export const drawerSignIn = cva({ base: { display: "flex", flexDirection: "column", pb: "2" } });

export const drawerCta = cva({ base: { width: "100%", textDecoration: "none" } });

/**
 * Swap at the shared `navWide` condition (`NAV_WIDE_BREAKPOINT`, 1024px), never a raw breakpoint:
 * the full header from there; on tablets and phones the lower-priority parts live in the menu.
 */
export const wideOnly = cva({ base: { display: "none", _navWide: { display: "inline-flex" } } });
export const belowWide = cva({ base: { _navWide: { display: "none" } } });
/** The Features group in the phone menu: its heading, then its links, set apart by a hairline. */
export const drawerGroup = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "1",
    pb: "3",
    mb: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
  },
});

export const drawerGroupHeading = cva({
  base: { textStyle: "label.sm", color: "text.secondary", margin: 0, px: "4", py: "2" },
});

/** The page you are on, in the phone menu: a primary edge and a heavier label, beside aria-current. */
export const drawerLinkCurrent = cva({
  base: { borderColor: "primary", color: "primary", fontWeight: "semibold" },
});

/** The "Coming soon" tag after an area's name in the phone menu. */
export const drawerSoon = cva({ base: { ml: "2", verticalAlign: "middle" } });

/**
 * The name beside the logo (owner, 9 Dec 2026: the name should be seen, not only the bubbles).
 * One size smaller on phones, so it fits beside the controls down to 320px with the 16px gutter.
 */
export const logoName = cva({
  base: {
    ml: "2",
    textStyle: { base: "heading.sm", sm: "heading.md" },
    fontWeight: "bold",
    lineHeight: "tight",
    color: "text.primary",
  },
});
