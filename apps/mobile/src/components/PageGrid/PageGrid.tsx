import { Children, isValidElement, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";
import { View } from "react-native";
import { NARROW_PAGE_LAYOUT, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import type { GridColumns, PageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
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
  pairFrom?: number;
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

/** A cell as drawn: its line on a wide page, and whether it runs the whole line. */
interface Placed {
  readonly cell: Cell;
  readonly spans: boolean;
}

/**
 * Cards side by side on a wide page (tablet plan, piece 3), as web's page grids: two columns from
 * 840 and three from 1024 where `maxColumns` allows, with the density gap both ways and every card
 * in a line as tall as the tallest. Reading order is the children's order, line by line. A cell is
 * laid out as a phone page (one column), so a grid or split inside it stays narrow. On a phone, or
 * any page that is not wide, it is one column with the page's gap: the same as today, and with one
 * column (`maxColumns` 1) every cell is laid out as a phone page.
 *
 * The cells are always the grid's own children, in one wrapping row on a wide page and one column
 * otherwise, so crossing a column step (840, 1024) moves them without drawing them afresh: an open
 * drawer, a typed figure or screen reader focus in a cell stays as the tablet turns. On a wide page
 * each cell starts at a share a little under `1 / columns` and grows, so no more than `columns`
 * fit a line and those share it equally; a full-width item, or a lone one under the odd rule, runs
 * the whole line, and empty shares after a lone cell keep it a cell wide.
 */
function PageGridRoot({
  children,
  maxColumns = 2,
  oddLastSpans = true,
  gap: gapKey = "density.gap",
  pairFrom,
  testID = "page-grid",
}: PageGridProps) {
  const theme = useTheme();
  const layout = usePageLayout();
  const textScale = useTextScale();
  const pairs = pairFrom !== undefined && layout.contentWidth / textScale >= pairFrom;
  const columns = Math.min(Math.max(layout.columns, pairs ? 2 : 1), maxColumns);
  const styles = useMemo(() => createStyles(theme, gapKey, columns), [theme, gapKey, columns]);
  const cells = Children.toArray(children).map(cellOf);
  const gap = theme.spacing[gapKey];
  const cellLayout = useMemo<PageLayout>(
    () => ({
      ...NARROW_PAGE_LAYOUT,
      contentWidth: Math.max(0, (layout.contentWidth - gap * (columns - 1)) / columns),
    }),
    [layout.contentWidth, gap, columns],
  );
  const grid = columns >= 2;
  // Each line's cells, then the empty shares that keep a lone cell a cell wide (odd rule off, or a
  // line cut short by a full-width item). Keys are the cells' own, so nothing remounts.
  const drawn: Array<Placed | { readonly empty: string }> = [];
  if (grid) {
    rowsOf(cells, columns).forEach((line, l) => {
      const [first] = line;
      const spans = first?.full === true || (oddLastSpans && line.length === 1);
      for (const cell of line) {
        drawn.push({ cell, spans });
      }
      if (!spans) {
        for (let i = line.length; i < columns; i += 1) {
          drawn.push({ empty: `empty-${l}-${i}` });
        }
      }
    });
  } else {
    for (const cell of cells) {
      drawn.push({ cell, spans: false });
    }
  }
  return (
    <View style={grid ? styles.grid : styles.base} testID={testID}>
      {drawn.map((item) =>
        "empty" in item ? (
          <View key={item.empty} style={styles.cell} testID={`${testID}-empty`} />
        ) : (
          <View
            key={item.cell.key}
            style={grid ? (item.spans ? styles.spanning : styles.cell) : undefined}
            testID={item.cell.testID}
          >
            {/* A full-width item, or a lone cell running the line, has the page's whole width. */}
            <PageLayoutContext.Provider value={grid && item.spans ? layout : cellLayout}>
              {item.cell.node}
            </PageLayoutContext.Provider>
          </View>
        ),
      )}
    </View>
  );
}

export const PageGrid = Object.assign(PageGridRoot, { Item: PageGridItem });
