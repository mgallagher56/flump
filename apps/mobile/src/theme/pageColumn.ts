import { createContext, useContext } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import type { Theme } from "./ThemeProvider/ThemeProvider";

/**
 * The widest a page's one column of content runs (tablet plan, piece 1, 11 Dec 2026). Phone
 * layouts are one column; on a tablet or an open foldable they would otherwise stretch edge to
 * edge (about 1,350 points on a 13-inch iPad in landscape). Past this width the column sits in the
 * middle and the canvas shows either side. Wide two and three column layouts (piece 3) set their
 * own widths. 720 fits the iPad mini in portrait (744 points) with the medium gutter.
 */
export const PAGE_COLUMN_MAX = 720;

/**
 * The widest a wide page's content runs (tablet plan, piece 3): web's main column. Only a page that
 * asks for it (`Screen`'s `column="wide"`) gets it, and only from `MOBILE_WIDTH_STEPS.wide`.
 */
export const PAGE_WIDE_MAX = 1200;

/** A page's one column of at most 720 (the default), or a wide page of at most 1200 from 840. */
export type PageColumn = "column" | "wide";

/**
 * The mobile app's own width steps (docs/ux/CROSS-PLATFORM.md, Breakpoints): from 600 a tablet
 * (Android's sw600dp line, which TabletOrientation.kt uses too, and the iPad mini in portrait),
 * from 840 a wide tablet window.
 */
export const MOBILE_WIDTH_STEPS = { tablet: 600, wide: 840 } as const;

/** From this page width a wide page's grid takes three columns, each at least about 300 points. */
export const PAGE_GRID_THREE_FROM = 1024;

/** The page gutter for a width: web's small, medium and large page gutters at the mobile steps. */
export function pageGutter(theme: Pick<Theme, "spacing">, width: number): number {
  if (width >= MOBILE_WIDTH_STEPS.wide) {
    return theme.spacing["page.gutter.lg"];
  }
  if (width >= MOBILE_WIDTH_STEPS.tablet) {
    return theme.spacing["page.gutter.md"];
  }
  return theme.spacing["page.gutter.sm"];
}

/**
 * How wide a page's content may run in a box this wide: 1200 for a wide page from 840, else 720.
 * Under 840 a wide page is the same one column as any other, so tablets in portrait do not change.
 */
export function pageColumnMax(column: PageColumn, width: number): number {
  return column === "wide" && width >= MOBILE_WIDTH_STEPS.wide ? PAGE_WIDE_MAX : PAGE_COLUMN_MAX;
}

/**
 * The room either side of a page's content in a box this wide: the gutter, or more where the box is
 * wider than the column (at most `max`) plus its gutters, so the column sits in the middle. Whole
 * points, so the two sides never differ by a hairline, rounded up so the content never runs a
 * point past `max` on an odd width (839 wide: 60 either side and 719 between, not 59 and 721).
 */
export function pageSide(
  theme: Pick<Theme, "spacing">,
  width: number,
  max: number = PAGE_COLUMN_MAX,
): number {
  const gutter = pageGutter(theme, width);
  return Math.max(gutter, Math.ceil((width - max) / 2));
}

/** How many columns a page grid takes. */
export type GridColumns = 1 | 2 | 3;

/**
 * A wide page's grid columns for its width (the page's own, less the side safe areas it pads): one
 * under 840, two from 840 and three from 1024, never more than `maxColumns`. At 1024 with the large
 * gutters and the density gap, three cells are (1024 - 80 - 32) / 3 = 304 points each.
 */
export function gridColumnsFor(width: number, maxColumns: GridColumns = 3): GridColumns {
  const fits: GridColumns =
    width >= PAGE_GRID_THREE_FROM ? 3 : width >= MOBILE_WIDTH_STEPS.wide ? 2 : 1;
  return fits < maxColumns ? fits : maxColumns;
}

/** What a page tells the content laid out in it (`usePageLayout`). */
export interface PageLayout {
  /** True on a wide page (`column="wide"`) at 840 or more: grids and splits spread out. */
  readonly wide: boolean;
  /** The width of the page's content between its sides; 0 where no page has measured it. */
  readonly contentWidth: number;
  /** How many grid columns fit (`gridColumnsFor`); 1 unless `wide`. */
  readonly columns: GridColumns;
}

/** The phone's layout: one column. Outside a `Screen` (a test, a cell of a grid) nothing spreads out. */
export const NARROW_PAGE_LAYOUT: PageLayout = { wide: false, contentWidth: 0, columns: 1 };

/** Provided by `Screen` from its measured width. */
export const PageLayoutContext = createContext<PageLayout>(NARROW_PAGE_LAYOUT);

/** The layout of the page this is drawn in: one column unless the page is wide. */
export function usePageLayout(): PageLayout {
  return useContext(PageLayoutContext);
}

/**
 * The layout a page of this column and width gives its content, with `side` either side of it.
 * Only a wide page at 840 or more is wide; every other page keeps today's one column.
 */
export function pageLayoutFor(column: PageColumn, width: number, side: number): PageLayout {
  const contentWidth = Math.max(0, width - 2 * side);
  if (column !== "wide" || width < MOBILE_WIDTH_STEPS.wide) {
    return { wide: false, contentWidth, columns: 1 };
  }
  return { wide: true, contentWidth, columns: gridColumnsFor(width) };
}

export interface WindowPageSides {
  /** The room either side of the column inside the left and right safe areas. */
  readonly side: number;
  /** From the window's left edge to the column: the left safe area plus `side`. */
  readonly left: number;
  /** From the window's right edge to the column: the right safe area plus `side`. */
  readonly right: number;
}

/**
 * The width of the box the signed-in pages fill when it is narrower than the window: beside the
 * tablet sidebar (piece 2), which the signed-in layout provides with the safe areas of that box
 * (no left inset: the sidebar holds it). Null where the pages fill the window.
 */
export const PageAreaWidthContext = createContext<number | null>(null);

/** True in a way-in card or a bottom sheet: a button fills it on a tablet too (`buttonMaxWidth`). */
export const ButtonsFillContext = createContext(false);

/**
 * The room either side of the page's column, for a row in it that runs edge to edge (`AreaTabs`):
 * what scrolls past is then cut by the screen, not by a margin. The header or page round it says it.
 */
export const PageSideContext = createContext(0);

/**
 * Where a page's column sits across the box the pages fill (the window, or beside the sidebar the
 * area right of it), for something drawn above the page (a header, a notice) so it lines up with
 * the column of the page under it. A page pads the left and right safe areas, so the column is
 * centred in what is left between them. Over a wide page, `wideSide` is the room the page itself
 * keeps either side of its content (`useRouteWideSide`): taken as it is, so the header follows the
 * page's own wide decision exactly rather than deciding again from the window's width.
 */
export function useWindowPageSides(
  theme: Pick<Theme, "spacing">,
  wideSide: number | null = null,
): WindowPageSides {
  const window = useWindowDimensions();
  const width = useContext(PageAreaWidthContext) ?? window.width;
  // Read from the context (null outside a provider, as in some tests) rather than the hook, which throws.
  const insets = useContext(SafeAreaInsetsContext);
  const insetLeft = insets?.left ?? 0;
  const insetRight = insets?.right ?? 0;
  const inner = Math.max(0, width - insetLeft - insetRight);
  const side = wideSide ?? pageSide(theme, inner);
  return { side, left: insetLeft + side, right: insetRight + side };
}
