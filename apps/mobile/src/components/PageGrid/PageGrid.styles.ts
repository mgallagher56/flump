import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * A grid's gap: the density gap (16, the default), 12 as web's goal list (`gap: 3`), or 32 as web's
 * Accounts groups (`groupsGrid`, 32 from `md`).
 */
export type PageGridGap = "density.gap" | "3" | "8";

/**
 * Web's page grids (`widgetGrid`, `ToolsGrid`) on a wide page: rows of equal cells with the density
 * gap (or the grid's own) between them both ways. Each row stretches its cells to the tallest, so a
 * row's cards end on one line. On a phone the grid is one column with the same gap, as the page's own.
 */
export const createStyles = (theme: Theme, gap: PageGridGap = "density.gap") =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing[gap] },
    row: { flexDirection: "row", alignItems: "stretch", gap: theme.spacing[gap] },
    // Equal shares of the row whatever their content; the content may grow to the row's height.
    cell: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  });
