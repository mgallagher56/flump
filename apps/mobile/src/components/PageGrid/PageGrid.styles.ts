import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * A grid's gap: the density gap (16, the default), 12 as web's goal list (`gap: 3`), or 32 as web's
 * Accounts groups (`groupsGrid`, 32 from `md`).
 */
export type PageGridGap = "density.gap" | "3" | "8";

/**
 * Web's page grids (`widgetGrid`, `ToolsGrid`) on a wide page: one wrapping row of cells with the
 * gap between them both ways. Each cell starts at `100 / (columns + 1)` percent and grows: `columns`
 * of them fit a line with their gaps and one more never does, and those on a line share it equally.
 * That needs a gap above 0 (every `PageGridGap` is): with none, `columns + 1` cells would just fit.
 * Each line stretches its cells to the tallest, so a line's cards end on one line. On a phone the
 * grid is one column with the same gap, as the page's own.
 */
export const createStyles = (theme: Theme, gap: PageGridGap = "density.gap", columns = 1) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing[gap] },
    grid: {
      alignSelf: "stretch",
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
      gap: theme.spacing[gap],
    },
    cell: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: `${100 / (columns + 1)}%`,
      minWidth: 0,
    },
    // A full-width item, or a lone cell under the odd rule: the whole line.
    spanning: { width: "100%" },
  });
