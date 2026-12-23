// The context file alone: the package's tabs entry loads the whole navigator and Expo's runtime.
import { BottomTabBarHeightCallbackContext } from "expo-router/build/react-navigation/bottom-tabs/utils/BottomTabBarHeightCallbackContext";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
  LABEL_SHRINK_STEP,
  LABEL_STYLE,
  MIN_LABEL_SCALE,
  SEAL_SIZE,
  tabLayout,
} from "./TabBar.styles";

interface TabBarItem {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
}

export interface TabBarProps {
  items: ReadonlyArray<TabBarItem>;
  /** The current tab's key. */
  activeKey: string;
  /**
   * Whether the page shown is the current tab's own, not another page of its area (Self Assessment
   * under Income). Only there does a tap on the current tab do nothing.
   */
  activeAtRoot?: boolean;
  onSelect: (key: string) => void;
}

/** How long a tab is held before its preview shows: the phone's own long press. */
const HOLD_MS = 500;

/**
 * The phone navigation (E12 S4, plan 9.7), drawn as web's W1 bottom bar (spec 2.12): each glyph in
 * a 32 point full stamp inked in the label's colour over the label, and the current tab on the raised
 * pill with its stamp as the mint seal (primary ink). A `tablist` of `tab`s with the current one announced as selected; every tab
 * is at least 48 by 48 (Pressable). One row with its icons at every text size: cells stay equal
 * while the longest label fits every cell and share space by label width after that, and the labels
 * grow only as far as the row holds them. Where that is short of the phone's text size, holding a
 * tab shows its icon and label at the full size over the page: lifting the finger opens the tab,
 * sliding off it does not, as the phone's own tab bars do.
 */
export function TabBar({ items, activeKey, activeAtRoot = true, onSelect }: TabBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const window = useWindowDimensions();
  const [width, setWidth] = useState(() => Math.max(0, window.width - theme.spacing["1"] * 2));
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
    // The measuring row is limited to 100% text, so only a smaller setting changes what it reports.
    const measuredAt = Math.min(textScale, 1);
    const widths: Array<number> = [];
    for (const item of items) {
      const width = measured.widths[item.key];
      if (width === undefined || width <= 0) {
        return;
      }
      widths.push(width / measuredAt);
    }
    return widths;
  }, [items, measureKey, measured, textScale]);

  // The backstop: a label that wraps on the device steps every label smaller for this width, text
  // size and labels.
  const backstopKey = `${width}\0${measureKey}`;
  const [stepped, setStepped] = useState({ key: backstopKey, shrink: 1 });
  const shrink = stepped.key === backstopKey ? stepped.shrink : 1;
  const layout = tabLayout({
    labels,
    width,
    fontSize: theme.textStyles[LABEL_STYLE].fontSize,
    textScale,
    measuredLabelWidths,
  });
  const labelScale = Math.max(MIN_LABEL_SCALE, layout.labelScale * shrink);

  // A label that nearly fills its pill would run past fully round ends, so the corners square off.
  const pillRadius =
    layout.cells === "proportional" || labelScale > 1 ? theme.radii.xl : theme.radii.full;

  // Text drawn as large as the person asked for needs no preview.
  const previews = labelScale < textScale;
  const [heldKey, setHeldKey] = useState<string | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endHold = useCallback(() => {
    if (holdTimer.current !== null) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    setHeldKey(null);
  }, []);
  const startHold = useCallback((key: string) => {
    if (holdTimer.current !== null) {
      clearTimeout(holdTimer.current);
    }
    holdTimer.current = setTimeout(() => setHeldKey(key), HOLD_MS);
  }, []);
  useEffect(() => endHold, [endHold]);
  const held = previews ? items.find((item) => item.key === heldKey) : undefined;

  const renderCell = (item: TabBarItem, index: number) => {
    const selected = item.key === activeKey;
    return (
      <View
        key={item.key}
        testID={`tab-cell-${item.key}`}
        style={
          layout.cells === "equal"
            ? styles.cell
            : [styles.proportionalCell, { flexBasis: layout.cellWidths[index] }]
        }
      >
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected }}
          accessibilityHint={tabPosition(index + 1, items.length)}
          testID={`tab-${item.key}`}
          style={[styles.tab, { borderRadius: pillRadius }, selected ? styles.selected : null]}
          onPressIn={previews ? () => startHold(item.key) : undefined}
          onPressOut={previews ? endHold : undefined}
          onPress={() => {
            if (!selected || !activeAtRoot) {
              onSelect(item.key);
            }
          }}
        >
          {selected ? (
            <TokenGradient
              name="tabCurrent"
              borderRadius={pillRadius}
              testID={`tab-${item.key}-face`}
            />
          ) : null}
          <IconTile
            name={item.icon}
            tone={selected ? "neutral" : "secondary"}
            size={SEAL_SIZE}
            growWithText={false}
            testID={`tab-${item.key}-icon`}
          />
          <Text
            textStyle={LABEL_STYLE}
            style={[styles.label, selected ? styles.labelSelected : null]}
            maxTextScale={labelScale}
            onTextLayout={(event) => {
              if (event.nativeEvent.lines.length > 1 && labelScale > MIN_LABEL_SCALE) {
                setStepped({ key: backstopKey, shrink: shrink * LABEL_SHRINK_STEP });
              }
            }}
          >
            {item.label}
          </Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.dock} testID="tab-bar-dock">
      {held ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.previewArea}
          testID="tab-preview"
        >
          <View style={styles.preview}>
            <IconTile name={held.icon} tone="neutral" />
            <Text textStyle="label.md" wholeWords style={styles.previewLabel}>
              {held.label}
            </Text>
          </View>
        </View>
      ) : null}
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
            const { width: nextWidth } = event.nativeEvent.layout;
            if (typeof nextWidth === "number" && nextWidth > 0) {
              setWidth(nextWidth);
            }
          }}
        >
          <View testID="tab-row" style={styles.row}>
            {items.map(renderCell)}
          </View>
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
                maxTextScale={1}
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
    </View>
  );
}
