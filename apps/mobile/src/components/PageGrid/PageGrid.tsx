import { Children, isValidElement, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";
import { View } from "react-native";
import { NARROW_PAGE_LAYOUT, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import type { GridColumns, PageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./PageGrid.styles";
import type { PageGridGap } from "./PageGrid.styles";

interface PageGridItemProps {
  children: ReactNode;
  /** "full" runs the item across the whole row, on a row of its own. */
  span?: "full";
  testID?: string;
}

export interface PageGridProps {
  /**
   * The cells, in reading order. Wrap one in `PageGrid.Item` to give it a span or a test id. A card
   * that should be as tall as its row takes `flexGrow: 1` in its own style.
   */
  children: ReactNode;
  /** The most columns the grid takes on a wide page. Defaults to 2, as web's page grids. */
  maxColumns?: GridColumns;
  /**
   * A cell left alone in its row (an odd last card in two columns) runs the whole row, as web's
   * `widgetGrid` odd rule, so the grid never leaves a hole. Defaults to true.
   */
  oddLastSpans?: boolean;
  /**
   * The gap between cells both ways, and down the one column on a phone: the density gap (16) by
   * default, or a grid's own, as web's goal list's 12 (`gap: 3`).
   */
  gap?: PageGridGap;
  testID?: string;
}

/** One cell of a `PageGrid`. Outside a grid it is a plain box. */
function PageGridItem({ children, testID }: PageGridItemProps) {
  return <View testID={testID}>{children}</View>;
}

interface Cell {
  readonly key: string;
  readonly node: ReactNode;
  readonly full: boolean;
  readonly testID?: string;
}

const isItem = (node: ReactNode): node is ReactElement<PageGridItemProps> =>
  isValidElement(node) && node.type === PageGridItem;

function cellOf(node: ReactNode, index: number): Cell {
  const key = isValidElement(node) && node.key !== null ? node.key : String(index);
  if (isItem(node)) {
    return {
      key,
      node: node.props.children,
      full: node.props.span === "full",
      testID: node.props.testID,
    };
  }
  return { key, node, full: false };
}

/** The cells in rows of `columns`; a full-width cell takes a row of its own. */
function rowsOf(cells: ReadonlyArray<Cell>, columns: number): Array<Array<Cell>> {
  const rows: Array<Array<Cell>> = [];
  let row: Array<Cell> = [];
  for (const cell of cells) {
    if (cell.full) {
      if (row.length > 0) {
        rows.push(row);
        row = [];
      }
      rows.push([cell]);
      continue;
    }
    row.push(cell);
    if (row.length === columns) {
      rows.push(row);
      row = [];
    }
  }
  if (row.length > 0) {
    rows.push(row);
  }
  return rows;
}

/**
 * Cards side by side on a wide page (tablet plan, piece 3), as web's page grids: two columns from
 * 840 and three from 1024 where `maxColumns` allows, with the density gap both ways and every card
 * in a row as tall as the tallest. Reading order is the children's order, row by row. A cell is
 * laid out as a phone page (one column), so a grid or split inside it stays narrow. On a phone, or
 * any page that is not wide, it is one column with the page's gap: the same as today, and with one
 * column (`maxColumns` 1) every cell is laid out as a phone page.
 *
 * Crossing a column step (840, 1024) re-wraps the cells into new rows, so their content is drawn
 * afresh: keep a grid's cells to cards that hold no input, and put a tool's fields in a
 * `SimulatorSplitLayout`, which keeps one tree.
 */
function PageGridRoot({
  children,
  maxColumns = 2,
  oddLastSpans = true,
  gap: gapKey = "density.gap",
  testID = "page-grid",
}: PageGridProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme, gapKey), [theme, gapKey]);
  const layout = usePageLayout();
  const columns = Math.min(layout.columns, maxColumns);
  const cells = Children.toArray(children).map(cellOf);
  const gap = theme.spacing[gapKey];
  const cellLayout = useMemo<PageLayout>(
    () => ({
      ...NARROW_PAGE_LAYOUT,
      contentWidth: Math.max(0, (layout.contentWidth - gap * (columns - 1)) / columns),
    }),
    [layout.contentWidth, gap, columns],
  );
  if (columns < 2) {
    // One column (a phone, or `maxColumns` 1 on a wide page): each cell is the grid's one column,
    // so it is laid out narrow too, never told the page is wide.
    return (
      <View style={styles.base} testID={testID}>
        {cells.map((cell) => (
          <View key={cell.key} testID={cell.testID}>
            <PageLayoutContext.Provider value={cellLayout}>{cell.node}</PageLayoutContext.Provider>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.base} testID={testID}>
      {rowsOf(cells, columns).map((row, r) => {
        const [first] = row;
        if (first?.full) {
          return (
            <View key={first.key} testID={first.testID}>
              {first.node}
            </View>
          );
        }
        // A lone cell runs the row (web's odd rule); otherwise empty shares keep each cell's width.
        const spans = oddLastSpans && row.length === 1;
        const empty = spans ? 0 : columns - row.length;
        return (
          <View key={first?.key ?? r} style={styles.row} testID={`${testID}-row-${r}`}>
            {row.map((cell) => (
              <View key={cell.key} style={styles.cell} testID={cell.testID}>
                <PageLayoutContext.Provider value={spans ? layout : cellLayout}>
                  {cell.node}
                </PageLayoutContext.Provider>
              </View>
            ))}
            {Array.from({ length: empty }, (_, i) => (
              <View key={`empty-${i}`} style={styles.cell} testID={`${testID}-empty`} />
            ))}
          </View>
        );
      })}
    </View>
  );
}

export const PageGrid = Object.assign(PageGridRoot, { Item: PageGridItem });
