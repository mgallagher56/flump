import { zIndex } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The sidebar's width, its left safe area aside (the approved mock-up, 11 December 2026): room for
 * the group names beside their stamps and chevrons, and on an iPad mini in portrait (744) still
 * leaves the page more than the 320 points a small phone has. "Savings and retirement" (owner,
 * 16 December 2026) is close to its row's label room and may run to two lines at the default text
 * size; it wraps between words and the row grows.
 */
export const SIDEBAR_WIDTH = 264;

/**
 * The sidebar's width at the person's text size: `SIDEBAR_WIDTH` grown with the text, so its names
 * keep the room they have at the default size (at 200% text, 528). Its names, stamps and chevrons
 * all grow with the text size and its padding does not, so this is room enough. Never narrower
 * than at the default size.
 */
export function sidebarColumnWidth(fontScale: number): number {
  return Math.round(SIDEBAR_WIDTH * Math.max(1, fontScale));
}

/** The hairline at the sidebar's right edge, between it and the pages. */
export const SIDEBAR_BORDER_WIDTH = StyleSheet.hairlineWidth;

/** The quick actions menu beside the sidebar: as wide as it is on a large phone. */
const SIDEBAR_MENU_WIDTH = 360;

/** Each row's stamp: More's 24 point stamp, as web's drawer rows. */
export const ROW_STAMP_SIZE = 24 as const;

/**
 * Maximum share of the sidebar column's height the pinned block (the theme switch, Profile, Send
 * feedback and Sign out) may take before they drop into the scroll list: 40% leaves the scroll list at least
 * 60% of the column, keeping them pinned at default text on every iPad (including landscape) while
 * falling back to one scroll list at large text.
 */
const PINNED_FOOTER_MAX_RATIO = 0.4;

const LIST_MIN_HEIGHT = 400;

/**
 * Whether the account rows stay pinned below the scroll list. Starts pinned until both column and
 * pinned block have measured positive heights; falls back into the scroll list when the pinned
 * block takes more than 40% of the column height or leaves too little for the list.
 */
export function shouldPinFooter(columnHeight: number, footerHeight: number): boolean {
  if (columnHeight <= 0 || footerHeight <= 0) {
    return true;
  }
  return (
    footerHeight <= columnHeight * PINNED_FOOTER_MAX_RATIO &&
    columnHeight - footerHeight >= LIST_MIN_HEIGHT
  );
}

/**
 * Whether a scroll list `viewport` high, holding `content`, scrolled to `offset`, has more below
 * its visible part (a point's slack for rounding).
 */
export function hasMoreBelow(viewport: number, content: number, offset: number): boolean {
  return viewport > 0 && content - (offset + viewport) > 1;
}

/**
 * Whether a scroll list scrolled to `offset` has more above its visible part (a point's slack for
 * rounding): then its top fades (`ListEndFade`, top edge).
 */
export function hasMoreAbove(offset: number): boolean {
  return offset > 1;
}

/**
 * The scroll viewport's own clearance below the safe area's top edge, as a spacing token. Rows
 * scrolled up stop here, a gap clear of the status bar, instead of running flush against it.
 */
export function listTopClearance(spacing: Theme["spacing"]): number {
  return spacing["3"];
}

/**
 * The list's top padding (scroll content): the clearance now sits outside the scroll viewport, so
 * it comes off the padding and the at-rest layout is unchanged (5 minus 3, then the clearance).
 */
export function listPaddingTop(spacing: Theme["spacing"]): number {
  return spacing["5"] - listTopClearance(spacing);
}

/** The scroll list's top fade (`ListEndFade`, top edge): solid at its top, clear at its foot. */
function listTopFadeHeight(spacing: Theme["spacing"]): number {
  return spacing["6"];
}

/**
 * The scroll list's foot fade (`ListEndFade`): 48 points, the last 16 of them solid. A row cut at
 * the list's edge can show a strip a few points high; a fade that only reaches full strength at
 * its very edge leaves that strip faintly in view (the theme switch's top edge, 17 December 2026),
 * so the strip's height is covered outright and the rows above fade out into it.
 */
export function listFadeHeight(spacing: Theme["spacing"]): number {
  return spacing["12"];
}

/** Where the fade turns solid, from its top (0) to its foot (1). */
export function listFadeSolidFrom(spacing: Theme["spacing"]): number {
  return 1 - spacing["4"] / listFadeHeight(spacing);
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    frame: { flex: 1 },
    beside: { flex: 1, flexDirection: "row" },
    pages: { flex: 1 },
    sidebar: {
      backgroundColor: theme.colors["surface.card"],
      borderRightWidth: SIDEBAR_BORDER_WIDTH,
      borderRightColor: theme.colors.border,
    },
    column: { flex: 1 },
    scroll: { flex: 1 },
    // The scroll viewport's own clearance at the top (see `listTopClearance`).
    scrollViewport: { flex: 1, marginTop: listTopClearance(theme.spacing) },
    list: {
      flexGrow: 1,
      gap: theme.spacing["1"],
      paddingTop: listPaddingTop(theme.spacing),
      paddingBottom: theme.spacing["5"],
      paddingHorizontal: theme.spacing["3"],
    },
    brand: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["3"],
      paddingBottom: theme.spacing["3"],
    },
    add: { marginHorizontal: theme.spacing["1"], marginBottom: theme.spacing["3"] },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
      borderRadius: theme.radii.lg,
    },
    // A group's pages sit in under its heading, their stamps under its label.
    rowInGroup: { paddingLeft: theme.spacing["3"] + theme.spacing["6"] },
    rowPressed: { backgroundColor: theme.colors["surface.subtle"] },
    rowCurrent: { backgroundColor: theme.colors["primary.subtle"] },
    label: { flex: 1, color: theme.colors["text.secondary"] },
    labelCurrent: { color: theme.colors.primary, fontWeight: "600" },
    chevron: { transform: [{ rotate: "0deg" }] },
    chevronOpen: { transform: [{ rotate: "90deg" }] },
    spacer: { flexGrow: 1, minHeight: theme.spacing["4"] },
    footer: {
      gap: theme.spacing["1"],
      paddingTop: theme.spacing["2"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    // The theme switch, Profile, Send feedback and Sign out as one block, measured for the pin threshold.
    accountRows: {
      gap: theme.spacing["1"],
    },
    // The account rows pinned below the list: inset like the list, so the hairline is too.
    footerPinned: {
      marginHorizontal: theme.spacing["3"],
      paddingBottom: theme.spacing["5"],
    },
    // The scroll list's foot over the pinned rows while more of it is below (`ListEndFade`).
    listFade: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      height: listFadeHeight(theme.spacing),
    },
    // The scroll list's top over its first rows while it is scrolled down (`ListEndFade`).
    listTopFade: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      height: listTopFadeHeight(theme.spacing),
    },
    // The colour theme switch at the foot, its words in line with the rows' stamps.
    theme: {
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    // The menu over everything, beside the sidebar's Add.
    layer: { ...StyleSheet.absoluteFill, zIndex: zIndex.overlay },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors["surface.scrim"] },
    menuArea: {
      ...StyleSheet.absoluteFill,
      alignItems: "flex-start",
      justifyContent: "flex-start",
    },
    menuBox: { width: SIDEBAR_MENU_WIDTH, maxWidth: "100%", flexShrink: 1 },
  });

/**
 * The padding that puts the menu beside the sidebar's Add: clear of the window's safe areas, with
 * the sidebar (`sidebarWidth`, and its left safe area) to its left. `insets` are null outside a
 * provider.
 */
export const createMenuAreaPadding = (
  theme: Theme,
  insets: EdgeInsets | null,
  sidebarWidth: number,
): ViewStyle => ({
  paddingTop: (insets?.top ?? 0) + theme.spacing["5"],
  paddingBottom: (insets?.bottom ?? 0) + theme.spacing["5"],
  paddingLeft: (insets?.left ?? 0) + sidebarWidth + SIDEBAR_BORDER_WIDTH + theme.spacing["3"],
  paddingRight: (insets?.right ?? 0) + theme.spacing["3"],
});
