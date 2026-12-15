import type { ViewStyle } from "react-native";
import type { Theme } from "./ThemeProvider/ThemeProvider";

type Space = keyof Theme["spacing"];

/** How many equal columns a fact grid takes on a wide page: web's `repeat(n, minmax(0, 1fr))`. */
export type FactGridColumns = 2 | 3 | 4;

export interface FactGridStyles {
  /** On the view that holds the cells. */
  readonly grid: ViewStyle;
  /** On each cell, directly inside the grid. */
  readonly cell: ViewStyle;
  /** On a cell that runs the whole row (web's `gridColumn: 1 / -1`). */
  readonly full: ViewStyle;
}

/**
 * A card's own list of facts in equal columns on a wide page (tablet plan, piece 3), as web's fact
 * grids from `sm` or `md` (`MortgageSummary`'s details two across, `MortgageTracker`'s costs three
 * across, `PensionDetails`' edit fields three across, an invoice's totals four across): the
 * cells wrap into rows of `columns`, `columnGap` apart side to side and `rowGap` apart down. Each
 * cell keeps its column's width, a lone last one too, as web's grid does.
 *
 * Only the styles change, never the views: a component puts these on the same grid and cells it
 * draws stacked on a phone, so nothing in a cell is drawn afresh as the page crosses 840. Each cell
 * takes its share with half the column gap either side, and the grid reaches half a gap past each
 * edge, so the outer cells line up with the card's content.
 */
export function factGridStyles(
  theme: Pick<Theme, "spacing">,
  columns: FactGridColumns,
  rowGap: Space,
  columnGap: Space,
): FactGridStyles {
  const half = theme.spacing[columnGap] / 2;
  return {
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      rowGap: theme.spacing[rowGap],
      marginHorizontal: -half,
    },
    cell: { width: `${100 / columns}%`, paddingHorizontal: half },
    full: { width: "100%", paddingHorizontal: half },
  };
}
