import { useMemo } from "react";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { NARROW_PAGE_LAYOUT, PageLayoutContext, usePageLayout } from "../../theme/pageColumn";
import type { PageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { ScreenPane } from "../Screen/Screen";
import { createStyles } from "./ListDetailLayout.styles";

/** The list's width on a wide page: about a phone's, as web's settings tabs and iPad's Settings. */
const LIST_DETAIL_LIST_WIDTH = 320;

export interface ListDetailLayoutProps {
  /** The rows that pick what the detail shows. On a wide page it scrolls on its own. */
  list: ReactNode;
  /**
   * What the picked row shows, laid out as a pane of the page (`ScreenPane`): a `Screen` in it
   * scrolls on its own and keeps the keyboard clear of its fields. Null shows `emptyDetail`.
   */
  detail: ReactNode;
  /** The list's width on a wide page. Defaults to 320. */
  listWidth?: number;
  /** Shown in the detail while nothing is picked. */
  emptyDetail?: ReactNode;
  testID?: string;
}

/**
 * A list beside its detail on a wide page (tablet plan, piece 3: Settings), as web's settings and
 * iPad's own Settings: the list on the left, the picked row's page on the right. Put it in a
 * `Screen` with `column="wide"` and `fillWhenWide`, so the page does not scroll and the two panes
 * scroll on their own. On a page that is not wide only the list is drawn, and a row opens its own
 * page as on a phone.
 */
export function ListDetailLayout({
  list,
  detail,
  listWidth = LIST_DETAIL_LIST_WIDTH,
  emptyDetail = null,
  testID = "list-detail",
}: ListDetailLayoutProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme, listWidth), [theme, listWidth]);
  const { wide } = usePageLayout();
  // The list is a phone's column: a grid or split in it stays narrow.
  const listLayout = useMemo<PageLayout>(
    () => ({ ...NARROW_PAGE_LAYOUT, contentWidth: listWidth }),
    [listWidth],
  );
  if (!wide) {
    return <View testID={testID}>{list}</View>;
  }
  return (
    <View style={styles.row} testID={testID}>
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        // A row acts on the first tap while a field in the detail has the keyboard open.
        keyboardShouldPersistTaps="handled"
        testID={`${testID}-list`}
      >
        <PageLayoutContext.Provider value={listLayout}>{list}</PageLayoutContext.Provider>
      </ScrollView>
      <View style={styles.detail} testID={`${testID}-detail`}>
        {detail === null ? (
          <View style={styles.empty}>{emptyDetail}</View>
        ) : (
          <ScreenPane>{detail}</ScreenPane>
        )}
      </View>
    </View>
  );
}
