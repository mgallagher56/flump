import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { ScrollView, View } from "react-native";
import type { LayoutChangeEvent, ScrollViewInstance } from "react-native";
import { COMING_SOON_TAG, tabPosition } from "../../copy/navigation";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles, LABEL_STYLE } from "./AreaTabs.styles";

interface AreaTab {
  readonly key: string;
  /** The page's name, as the menus say it: what a screen reader hears. */
  readonly label: string;
  /** What the row draws instead, where the name is too long to sit beside its neighbours. */
  readonly shortLabel?: string;
  /** The page's area is not open to the person yet. */
  readonly comingSoon?: boolean;
}

export interface AreaTabsProps {
  /** The area's pages, in the menus' order. */
  items: ReadonlyArray<AreaTab>;
  activeKey: string;
  /** Says what the row is after each name, for example "Income pages", for a screen reader. */
  label: string;
  onSelect: (key: string) => void;
}

/**
 * The room either side of the page's column. The header or the page that draws the row says it, and
 * lets the row run edge to edge, so names scrolling past are cut by the screen, not by a margin.
 */
export const AreaTabsSideContext = createContext(0);

/**
 * The pages of one area as a row above the page's title, web's `AreaTabs` (owner, 23 December 2026).
 * It scrolls away with the title. Where the names do not fit (large text, four pages) the row
 * scrolls sideways, with the current page brought into view. They are links, as on web, not a
 * second set of tabs beside the bar's, which may hold the same names. With one page there is nothing to
 * choose, so it draws nothing.
 */
export function AreaTabs({ items, activeKey, label, onSelect }: AreaTabsProps) {
  const theme = useTheme();
  const side = useContext(AreaTabsSideContext);
  const styles = useMemo(() => createStyles(theme, side), [theme, side]);
  const scroller = useRef<ScrollViewInstance | null>(null);
  const viewport = useRef(0);
  const places = useRef(new Map<string, { x: number; width: number }>());

  // The current page's end in view, whichever of the row and the tab is laid out last.
  const showCurrent = useCallback(() => {
    const place = places.current.get(activeKey);
    if (place && viewport.current > 0) {
      const x = Math.max(0, place.x + place.width + side - viewport.current);
      scroller.current?.scrollTo({ x, animated: false });
    }
  }, [activeKey, side]);
  useEffect(showCurrent, [showCurrent]);

  if (items.length < 2) {
    return null;
  }
  return (
    <View style={styles.root} testID="area-tabs">
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onLayout={(event: LayoutChangeEvent) => {
          viewport.current = event.nativeEvent.layout.width;
          showCurrent();
        }}
      >
        {items.map((item, index) => {
          const selected = item.key === activeKey;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="link"
              accessibilityState={{ selected }}
              accessibilityLabel={
                item.comingSoon ? `${item.label}, ${COMING_SOON_TAG}` : item.label
              }
              accessibilityHint={`${label}, ${tabPosition(index + 1, items.length)}`}
              testID={`area-tab-${item.key}`}
              style={[styles.tab, selected ? styles.tabCurrent : null]}
              onLayout={(event: LayoutChangeEvent) => {
                const { x, width } = event.nativeEvent.layout;
                places.current.set(item.key, { x, width });
                if (selected) {
                  showCurrent();
                }
              }}
              onPress={() => {
                if (!selected) {
                  onSelect(item.key);
                }
              }}
            >
              <Text
                textStyle={LABEL_STYLE}
                style={[styles.label, selected ? styles.labelCurrent : null]}
              >
                {item.shortLabel ?? item.label}
              </Text>
              {item.comingSoon ? (
                <Text textStyle="label.sm" style={styles.tag}>
                  {COMING_SOON_TAG}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
