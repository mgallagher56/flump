import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { NARROW_PAGE_LAYOUT, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./SimulatorSplitLayout.styles";
import type { SimulatorSplitGap } from "./SimulatorSplitLayout.styles";

export interface SimulatorSplitLayoutProps {
  /** The inputs. First in reading order, and the left column on a wide page. */
  controls: ReactNode;
  /** The outcome and what follows it. After the controls, and the right column on a wide page. */
  results?: ReactNode;
  /** How many of 12 columns the controls take on a wide page: 5 (the default) or 4, as web's. */
  controlsSpan?: 4 | 5;
  /**
   * The gap down each column and, stacked, between the two: 16 (web's `gap: 4`, the default) or
   * 12, for a tool whose fields sit 12 apart on a phone, so its phone look does not change. Side by
   * side the columns are 24 apart either way, as web's from `lg`.
   */
  gap?: SimulatorSplitGap;
  /** Defaults to "simulator-split". */
  testID?: string;
}

/**
 * A tool's inputs beside its outcome on a wide page (tablet plan, piece 3), as web's
 * `SimulatorSplitLayout` from `lg`: the controls in 5 (or 4) twelfths on the left, the results in
 * the rest. Anywhere else, the controls then the results in one column, as on a phone today. A
 * screen reader meets the controls first either way. Each column is laid out as a phone page, so
 * nothing inside it spreads out again. With no results the controls take the whole width and keep
 * the page's own layout, so a tool inside them (a what-if zone's one input panel) can split itself.
 *
 * Unlike web's, the controls column is not sticky: both columns scroll with the page. A calculator
 * that must keep its outcome in view holds it in `Screen`'s `header` or `stickyHeader` instead.
 */
export function SimulatorSplitLayout({
  controls,
  results,
  controlsSpan = 5,
  gap = "4",
  testID = "simulator-split",
}: SimulatorSplitLayoutProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme, gap), [theme, gap]);
  const page = usePageLayout();
  const hasResults = results !== undefined && results !== null && results !== false;
  const split = page.wide && hasResults;
  // One tree either way, so turning the tablet moves the inputs without remounting them (a field
  // keeps its focus and words). Inside two columns the page is narrow: nothing spreads out again.
  // Controls alone have the whole width, so they keep the page's layout.
  return (
    <View style={split ? styles.split : styles.stacked} testID={testID}>
      <PageLayoutContext.Provider value={hasResults ? NARROW_PAGE_LAYOUT : page}>
        <View
          style={
            split
              ? [styles.column, styles.side, controlsSpan === 4 ? styles.span4 : styles.span5]
              : styles.column
          }
          testID={`${testID}-controls`}
        >
          {controls}
        </View>
        {hasResults ? (
          <View
            style={
              split
                ? [styles.column, styles.side, controlsSpan === 4 ? styles.span8 : styles.span7]
                : styles.column
            }
            testID={`${testID}-results`}
          >
            {results}
          </View>
        ) : null}
      </PageLayoutContext.Provider>
    </View>
  );
}
