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
 * The mobile app's own width steps (docs/ux/CROSS-PLATFORM.md, Breakpoints): from 600 a tablet
 * (Android's sw600dp line, which TabletOrientation.kt uses too, and the iPad mini in portrait),
 * from 840 a wide tablet window.
 */
export const MOBILE_WIDTH_STEPS = { tablet: 600, wide: 840 } as const;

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
 * The room either side of a page's content in a box this wide: the gutter, or more where the box is
 * wider than the column plus its gutters, so the column sits in the middle. Whole points, so the two
 * sides never differ by a hairline.
 */
export function pageSide(theme: Pick<Theme, "spacing">, width: number): number {
  const gutter = pageGutter(theme, width);
  return Math.max(gutter, Math.floor((width - PAGE_COLUMN_MAX) / 2));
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

/**
 * Where a page's column sits across the box the pages fill (the window, or beside the sidebar the
 * area right of it), for something drawn above the page (a header, a notice) so it lines up with
 * the column of the page under it. A page pads the left and right safe areas, so the column is
 * centred in what is left between them.
 */
export function useWindowPageSides(theme: Pick<Theme, "spacing">): WindowPageSides {
  const window = useWindowDimensions();
  const width = useContext(PageAreaWidthContext) ?? window.width;
  // Read from the context (null outside a provider, as in some tests) rather than the hook, which throws.
  const insets = useContext(SafeAreaInsetsContext);
  const insetLeft = insets?.left ?? 0;
  const insetRight = insets?.right ?? 0;
  const side = pageSide(theme, Math.max(0, width - insetLeft - insetRight));
  return { side, left: insetLeft + side, right: insetRight + side };
}
