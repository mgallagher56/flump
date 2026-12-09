// The context file alone: the package's tabs entry loads the whole navigator and Expo's runtime.
import { BottomTabBarHeightCallbackContext } from "expo-router/build/react-navigation/bottom-tabs/utils/BottomTabBarHeightCallbackContext";
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { TAB_BAR_LABEL, tabPosition } from "../../copy/navigation";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { IconTile } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { TokenGradient } from "../TokenGradient/TokenGradient";
import {
  createStyles,
  LABEL_FIT_EPSILON,
  LABEL_STYLE,
  overflowCues,
  SEAL_SIZE,
  scrollTargetForTab,
  tabLayout,
} from "./TabBar.styles";
import type { RowCells } from "./TabBar.styles";

interface TabBarItem {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
}

export interface TabBarProps {
  items: ReadonlyArray<TabBarItem>;
  /** The current tab's key. */
  activeKey: string;
  onSelect: (key: string) => void;
}

function EdgeFade({
  side,
  color,
  width,
  height,
  style,
}: {
  side: "left" | "right";
  color: string;
  width: number;
  height: number;
  style: object;
}) {
  const id = `tab-fade-${side}-${useId().replaceAll(/[^A-Za-z0-9_-]/g, "")}`;
  if (width <= 0 || height <= 0) {
    return null;
  }
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={style}
      testID={`tab-fade-${side}`}
    >
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={side === "left" ? "1" : "0"} />
            <Stop offset="1" stopColor={color} stopOpacity={side === "left" ? "0" : "1"} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * The phone navigation (E12 S4, plan 9.7), drawn as web's W1 bottom bar (spec 2.12): each glyph in
 * a 32 point full stamp inked in the label's colour over the label, and the current tab on the raised
 * pill with its stamp as the mint seal (primary ink). A `tablist` of `tab`s with the current one announced as selected; every tab
 * is at least 48 by 48 (Pressable). At large text the icons go; cells stay equal while the longest
 * label fits every cell and share space by label width when the sum fits. When one row cannot hold
 * the labels the tabs take two fixed rows, so every tab stays on screen; only when even that fails
 * (the two largest iOS accessibility sizes, or smaller ones on the narrowest phones) does the row
 * scroll sideways, with an edge fade cue and the active tab scrolled into view.
 */
export function TabBar({ items, activeKey, onSelect }: TabBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const window = useWindowDimensions();
  const [width, setWidth] = useState(() => Math.max(0, window.width - theme.spacing["1"] * 2));
  const [height, setHeight] = useState(0);
  const textScale = useTextScale();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  const labels = useMemo(() => items.map((item) => item.label), [items]);
  const labelsKey = useMemo(
    () => items.map((item) => `${item.key}:${item.label}`).join("\0"),
    [items],
  );
  const measureKey = `${textScale}\0${labelsKey}`;
  const measureKeyRef = useRef(measureKey);
  measureKeyRef.current = measureKey;
  const [measured, setMeasured] = useState<{
    readonly key: string;
    readonly widths: Readonly<Record<string, number>>;
  }>(() => ({ key: measureKey, widths: {} }));

  const onMeasureLabel = useCallback((eventKey: string, itemKey: string, nextWidth: number) => {
    if (eventKey !== measureKeyRef.current) {
      return;
    }
    if (!Number.isFinite(nextWidth) || nextWidth <= 0) {
      return;
    }
    setMeasured((prev) => {
      const current = prev.key === eventKey ? prev.widths : {};
      const merged = Math.max(current[itemKey] ?? 0, nextWidth);
      if (current[itemKey] === merged && prev.key === eventKey) {
        return prev;
      }
      return { key: eventKey, widths: { ...current, [itemKey]: merged } };
    });
  }, []);

  const measuredLabelWidths = useMemo(() => {
    if (measured.key !== measureKey) {
      return;
    }
    const widths: Array<number> = [];
    for (const item of items) {
      const width = measured.widths[item.key];
      if (width === undefined || width <= 0) {
        return;
      }
      widths.push(width);
    }
    return widths;
  }, [items, measureKey, measured]);

  // The backstop: a label that wraps on the device steps the bar down one layout for this width,
  // text size and labels (one row to two rows, two rows to the scrolling row).
  const backstopKey = `${width}\0${measureKey}`;
  const [forced, setForced] = useState<{
    readonly key: string;
    readonly level: "rows" | "scroll";
  } | null>(null);
  const forcedLevel = forced?.key === backstopKey ? forced.level : null;
  const layout = tabLayout({
    labels,
    width,
    fontSize: theme.textStyles[LABEL_STYLE].fontSize * textScale,
    textScale,
    measuredLabelWidths,
    skipOneRow: forcedLevel === "rows",
  });
  const isScroll = layout.mode === "scroll" || forcedLevel === "scroll";
  const wrapLevel = layout.mode === "rows" ? "scroll" : "rows";

  const scrollRef = useRef<ScrollViewInstance | null>(null);
  // Each cell's last layout, and whether it was measured in the scrolling row: fixed rows place the
  // cells elsewhere (a second row's cells start at 0), so only a scrolling-row entry is used.
  const cellsRef = useRef<Record<string, { x: number; width: number; inScroll: boolean }>>({});
  const scrollXRef = useRef(0);
  const scrolledForKey = useRef<string | null>(null);
  const lastSentX = useRef<number | null>(null);
  const [cues, setCues] = useState(() =>
    overflowCues({ scroll: isScroll, scrollX: 0, viewportWidth: width, contentWidth: 0 }),
  );
  const cuesRef = useRef(cues);
  const [contentWidth, setContentWidth] = useState(0);

  const syncCues = useCallback(
    (scroll: boolean, scrollX: number, viewportWidth: number, contentW: number) => {
      const next = overflowCues({ scroll, scrollX, viewportWidth, contentWidth: contentW });
      if (next.left === cuesRef.current.left && next.right === cuesRef.current.right) {
        return;
      }
      cuesRef.current = next;
      setCues(next);
    },
    [],
  );

  const edgePadding = theme.spacing["6"];
  const scrollActiveIntoView = useCallback(() => {
    if (!isScroll) {
      return;
    }
    const cell = cellsRef.current[activeKey];
    if (!cell?.inScroll) {
      return;
    }
    if (scrolledForKey.current === activeKey && contentWidth > 0) {
      return;
    }
    const target = scrollTargetForTab({
      cellX: cell.x,
      cellWidth: cell.width,
      scrollX: scrollXRef.current,
      viewportWidth: width,
      contentWidth,
      edgePadding,
    });
    if (contentWidth > 0) {
      scrolledForKey.current = activeKey;
    }
    if (target !== null && target !== lastSentX.current) {
      lastSentX.current = target;
      scrollRef.current?.scrollTo({ x: target, animated: false });
    }
  }, [activeKey, contentWidth, edgePadding, isScroll, width]);

  useEffect(() => {
    scrolledForKey.current = null;
    lastSentX.current = null;
    if (!isScroll) {
      scrollXRef.current = 0;
      setContentWidth(0);
    }
  }, [activeKey, isScroll]);

  useEffect(() => {
    scrollActiveIntoView();
  }, [scrollActiveIntoView]);

  useEffect(() => {
    syncCues(isScroll, scrollXRef.current, width, contentWidth);
  }, [contentWidth, isScroll, syncCues, width]);

  const renderCell = (item: TabBarItem, index: number, cells: RowCells | "scroll") => {
    const selected = item.key === activeKey;
    const cellStyle =
      cells === "scroll"
        ? styles.scrollCell
        : cells === "proportional"
          ? [
              styles.proportionalCell,
              { flexBasis: (layout.labelWidths[index] ?? 0) + LABEL_FIT_EPSILON },
            ]
          : styles.cell;
    return (
      <View
        key={item.key}
        testID={`tab-cell-${item.key}`}
        style={cellStyle}
        onLayout={(event) => {
          const { x, width: cellWidth } = event.nativeEvent.layout;
          cellsRef.current[item.key] = { x, width: cellWidth, inScroll: isScroll };
          if (item.key === activeKey) {
            scrollActiveIntoView();
          }
        }}
      >
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected }}
          accessibilityHint={tabPosition(index + 1, items.length)}
          testID={`tab-${item.key}`}
          style={[
            styles.tab,
            layout.showIcons ? null : styles.tabLabelOnly,
            selected ? styles.selected : null,
          ]}
          onPress={() => {
            if (!selected) {
              onSelect(item.key);
            }
          }}
        >
          {selected ? (
            <TokenGradient
              name="tabCurrent"
              borderRadius={theme.radii.full}
              testID={`tab-${item.key}-face`}
            />
          ) : null}
          {layout.showIcons ? (
            <IconTile
              name={item.icon}
              tone={selected ? "neutral" : "secondary"}
              size={SEAL_SIZE}
              testID={`tab-${item.key}-icon`}
            />
          ) : null}
          <Text
            textStyle={LABEL_STYLE}
            style={[styles.label, selected ? styles.labelSelected : null]}
            onTextLayout={
              isScroll
                ? undefined
                : (event) => {
                    if (event.nativeEvent.lines.length > 1) {
                      setForced({ key: backstopKey, level: wrapLevel });
                    }
                  }
            }
          >
            {item.label}
          </Text>
        </Pressable>
      </View>
    );
  };

  const content = isScroll ? (
    <View testID="tab-row" style={styles.scrollRow}>
      {items.map((item, index) => renderCell(item, index, "scroll"))}
    </View>
  ) : (
    <View style={layout.rows.length > 1 ? styles.rows : null}>
      {layout.rows.map((row) => (
        <View key={row.indices.join("-")} testID="tab-row" style={styles.row}>
          {row.indices.map((index) => {
            const item = items[index];
            return item ? renderCell(item, index, row.cells) : null;
          })}
        </View>
      ))}
    </View>
  );

  return (
    <SafeAreaView
      edges={["right", "bottom", "left"]}
      style={styles.bar}
      testID="tab-bar-frame"
      // The navigator's tab bar height (bottom safe area included) is this bar's own, so a page
      // above it makes room only for the part of the keyboard that covers the page (S22).
      onLayout={(event) => reportHeight?.(event.nativeEvent.layout.height)}
    >
      <View
        accessibilityRole="tablist"
        accessibilityLabel={TAB_BAR_LABEL}
        style={styles.tablist}
        testID="tab-bar"
        onLayout={(event) => {
          const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
          if (typeof nextWidth === "number" && nextWidth > 0) {
            setWidth(nextWidth);
          }
          if (typeof nextHeight === "number" && nextHeight >= 0) {
            setHeight(nextHeight);
          }
        }}
      >
        {isScroll ? (
          <>
            <ScrollView
              ref={scrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              contentContainerStyle={styles.scrollRow}
              testID="tab-scroll"
              onContentSizeChange={(w) => setContentWidth(w)}
              onScroll={(event) => {
                const x = event.nativeEvent.contentOffset.x;
                scrollXRef.current = x;
                lastSentX.current = null;
                syncCues(isScroll, x, width, contentWidth);
              }}
            >
              {content}
            </ScrollView>
            {cues.left ? (
              <EdgeFade
                side="left"
                color={theme.colors["surface.card"]}
                width={edgePadding}
                height={height}
                style={[styles.fade, styles.fadeLeft]}
              />
            ) : null}
            {cues.right ? (
              <EdgeFade
                side="right"
                color={theme.colors["surface.card"]}
                width={edgePadding}
                height={height}
                style={[styles.fade, styles.fadeRight]}
              />
            ) : null}
          </>
        ) : (
          content
        )}
        <View
          key={measureKey}
          testID="tab-measure-row"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.measureRow}
        >
          {items.map((item) => (
            <Text
              key={item.key}
              testID={`tab-measure-${item.key}`}
              textStyle={LABEL_STYLE}
              style={styles.label}
              onLayout={(event) => {
                onMeasureLabel(measureKey, item.key, event.nativeEvent.layout.width);
              }}
              onTextLayout={(event) => {
                const lineWidth = event.nativeEvent.lines.reduce(
                  (sum, line) => sum + line.width,
                  0,
                );
                if (lineWidth > 0) {
                  onMeasureLabel(measureKey, item.key, lineWidth);
                }
              }}
            >
              {item.label}
            </Text>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}
