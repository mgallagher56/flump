import { breakpoints } from "@flump/tokens/native";
import { useContext } from "react";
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

/** The page gutter for a width, stepped at the web's breakpoints as `PageBody` steps it. */
export function pageGutter(theme: Pick<Theme, "spacing">, width: number): number {
  if (width >= breakpoints.lg) {
    return theme.spacing["page.gutter.lg"];
  }
  if (width >= breakpoints.md) {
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

/**
 * `pageSide` for something drawn across the whole window inside the left and right safe areas
 * (a header, a notice above the page), so it lines up with the column of a page under it.
 */
export function useWindowPageSide(theme: Theme): number {
  const { width } = useWindowDimensions();
  // Read from the context (null outside a provider, as in some tests) rather than the hook, which throws.
  const insets = useContext(SafeAreaInsetsContext);
  return pageSide(theme, Math.max(0, width - (insets?.left ?? 0) - (insets?.right ?? 0)));
}
