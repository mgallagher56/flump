import { homeGridBands } from "@flump/copy/homeGrid";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { NARROW_PAGE_LAYOUT, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import type { PageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { createStyles } from "./HomeGrid.styles";

interface HomeGridCell {
  key: string;
  isChart: boolean;
  /** The person asked for the full width. */
  isWide: boolean;
  node: ReactNode;
}

export interface HomeGridProps {
  /** Cards and charts in the person's order. */
  items: ReadonlyArray<HomeGridCell>;
  testID?: string;
}

/** Two cards share a row from this width, at the person's text size. */
const PAIR_FROM = 520;

/** Whether Home has room for two columns, so a card's width is a choice worth offering. */
export function useHomePairs(): boolean {
  const { contentWidth, columns } = usePageLayout();
  const textScale = useTextScale();
  return columns > 1 || contentWidth / textScale >= PAIR_FROM;
}

/**
 * Home's cards and charts in one order: one column on a phone, and on a tablet two, filled as web
 * fills them. A chart is as tall as the two cards beside it, and no hole is left.
 */
export function HomeGrid({ items, testID = "home-grid" }: HomeGridProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const layout = usePageLayout();
  const pairs = useHomePairs();
  const half = useMemo<PageLayout>(
    () => ({
      ...NARROW_PAGE_LAYOUT,
      contentWidth: Math.max(0, (layout.contentWidth - theme.spacing["density.gap"]) / 2),
    }),
    [layout.contentWidth, theme],
  );
  if (!pairs) {
    return (
      <View style={styles.base} testID={testID}>
        {items.map(({ key, node }) => (
          <View key={key}>{node}</View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.base} testID={testID}>
      {homeGridBands(items).map((columns) => (
        <View key={items[columns[0]?.[0]?.index ?? 0]?.key} style={styles.band}>
          {columns.map((cells, side) => (
            <View key={side} style={styles.column} testID={`${testID}-column`}>
              <PageLayoutContext.Provider value={columns.length > 1 ? half : layout}>
                {cells.map(({ index }) => (
                  <View key={items[index]?.key} style={styles.cell}>
                    {items[index]?.node}
                  </View>
                ))}
              </PageLayoutContext.Provider>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
