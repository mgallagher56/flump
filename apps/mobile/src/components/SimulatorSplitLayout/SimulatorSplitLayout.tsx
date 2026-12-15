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
  /**
   * The outcome and what follows it. After the controls, and the right column on a wide page.
   * Leave it out (undefined) only for a split that never has results; for results that come and
   * go, pass `null` (or `false`) while there are none, so the controls keep one layout throughout.
   */
  results?: ReactNode;
  /** How many of 12 columns the controls take on a wide page: 5 (the default) or 4, as web's. */
  controlsSpan?: 4 | 5;
  /**
   * The gap down each column and, stacked, between the two: 16 (web's `gap: 4`, the default) or
   * 12 or 24, for a tool whose parts sit that far apart on a phone (Savings' panels 12, a
   * calculator 24), so its phone look does not change. Side by side the columns are 24 apart
   * whatever the gap, as web's from `lg`.
   */
  gap?: SimulatorSplitGap;
  /**
   * Stacked (a phone, or a page under 840), "results-first" puts the outcome above the inputs, for
   * a tool whose phone layout leads with its outcome (Mortgage estimates' tools). Side by side the
   * controls always come first, on the left, as web's. Defaults to "controls-first".
   */
  stackedOrder?: "controls-first" | "results-first";
  /** Defaults to "simulator-split". */
  testID?: string;
}

/**
 * A tool's inputs beside its outcome on a wide page (tablet plan, piece 3), as web's
 * `SimulatorSplitLayout` from `lg`: the controls in 5 (or 4) twelfths on the left, the results in
 * the rest. Anywhere else, the controls then the results in one column, as on a phone today. A
 * screen reader meets the controls first either way. Each column is laid out as a phone page, so
 * nothing inside it spreads out again.
 *
 * The controls' layout follows whether the caller gives a results slot at all, never whether the
 * results are drawn right now. With `results` left out (undefined) the controls take the whole
 * width and keep the page's own layout, so a tool inside them (a what-if zone's one input panel)
 * can split itself. With a results slot, even an empty one (`null` or `false`), the controls are
 * laid out as a phone page throughout: while it is empty they take the whole width, and when the
 * results arrive the columns form around them. So results appearing or going never changes the
 * layout a `PageGrid` or a split inside the controls sees, which would redraw it and lose a field's
 * focus and words. A caller whose results come and go passes `null` while there are none.
 *
 * Unlike web's, the controls column is not sticky: both columns scroll with the page. A calculator
 * that must keep its outcome in view holds it in `Screen`'s `header` or `stickyHeader` instead.
 */
export function SimulatorSplitLayout({
  controls,
  results,
  controlsSpan = 5,
  gap = "4",
  stackedOrder = "controls-first",
  testID = "simulator-split",
}: SimulatorSplitLayoutProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme, gap), [theme, gap]);
  const page = usePageLayout();
  // The slot, not its content right now, decides the controls' layout (see above).
  const hasResultsSlot = results !== undefined;
  const hasResults = hasResultsSlot && results !== null && results !== false;
  const split = page.wide && hasResults;
  // Keyed columns, so a stacked results-first split turning across 840 moves its columns rather
  // than drawing them afresh: the inputs keep their words either way round (tests prove the
  // words; that focus survives too is not tested and may need a device check).
  const resultsFirst = !split && stackedOrder === "results-first";
  const controlsColumn = (
    <View
      key="controls"
      style={
        split
          ? [styles.column, styles.side, controlsSpan === 4 ? styles.span4 : styles.span5]
          : styles.column
      }
      testID={`${testID}-controls`}
    >
      {controls}
    </View>
  );
  const resultsColumn = hasResults ? (
    <View
      key="results"
      style={
        split
          ? [styles.column, styles.side, controlsSpan === 4 ? styles.span8 : styles.span7]
          : styles.column
      }
      testID={`${testID}-results`}
    >
      {results}
    </View>
  ) : null;
  // One tree either way, so turning the tablet moves the inputs without remounting them (a field
  // should keep its focus as well as its words; only the words are tested). Inside two columns
  // the page is narrow: nothing spreads out again.
  // Controls with no results slot have the whole width for good, so they keep the page's layout.
  return (
    <View style={split ? styles.split : styles.stacked} testID={testID}>
      <PageLayoutContext.Provider value={hasResultsSlot ? NARROW_PAGE_LAYOUT : page}>
        {resultsFirst ? [resultsColumn, controlsColumn] : [controlsColumn, resultsColumn]}
      </PageLayoutContext.Provider>
    </View>
  );
}
