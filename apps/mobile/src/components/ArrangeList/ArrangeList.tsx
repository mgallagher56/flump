import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { useEffect, useMemo, useRef } from "react";
import { Animated, Platform, View } from "react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import type { IconName } from "../../navigation/navItems";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Pressable } from "../Pressable/Pressable";
import type { PressableRef } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ArrangeList.styles";
import { useRowDrag } from "./useRowDrag";

interface ArrangeItem {
  key: string;
  name: string;
  icon: IconName;
  tone: IconTileTone;
  /** False for a chart while it is not known whose choices they are: it only shows its place. */
  canChange: boolean;
}

export interface ArrangeListProps {
  /** What Home shows, in order. */
  items: ReadonlyArray<ArrangeItem>;
  onMove: (key: string, to: number) => void;
  /** Opens every choice for one: the same moves as buttons, its width, and taking it off. */
  onChoose: (key: string) => void;
  onTakeOff: (key: string) => void;
}

/**
 * Everything on Home as short rows, so one drag by the handle can carry a card or chart past all
 * the others. The handle is for a finger only: a screen reader and a keyboard use the row's button.
 */
export function ArrangeList({ items, onMove, onChoose, onTakeOff }: ArrangeListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { lifted, drags } = useRowDrag({
    keys: items.map(({ key }) => key),
    gap: theme.spacing["2"],
    onDrop: onMove,
  });
  // The button pressed goes with its row, so a screen reader moves to the row that takes its place.
  const names = useRef(new Map<string, PressableRef>());
  const takenOff = useRef<{ key: string; place: number } | null>(null);
  useEffect(() => {
    const gone = takenOff.current;
    if (gone && !items.some(({ key }) => key === gone.key)) {
      takenOff.current = null;
      const next = items[Math.min(gone.place, items.length - 1)];
      focusScreenReader(next && names.current.get(next.key));
    }
  }, [items]);
  return (
    <View style={styles.base} testID="arrange-list">
      {items.map(({ key, name, icon, tone, canChange }, i) => {
        const id = `arrange-${key.replace(":", "-")}`;
        return (
          <Animated.View
            key={key}
            style={[
              styles.row,
              lifted === key ? styles.lifted : null,
              { transform: [{ translateY: drags.offsetOf(key) }] },
            ]}
            testID={id}
            onLayout={({ nativeEvent: { layout } }) =>
              drags.place(key, { y: layout.y, height: layout.height })
            }
          >
            {canChange ? (
              <View
                {...SAID_BY_CHART}
                {...drags.handlersFor(key)}
                style={styles.control}
                testID={`${id}-handle`}
              >
                <Icon name="grip-vertical" size="md" color="secondary" />
              </View>
            ) : (
              <View style={styles.control} />
            )}
            <Pressable
              ref={(view: PressableRef | null) => {
                if (view) {
                  names.current.set(key, view);
                } else {
                  names.current.delete(key);
                }
              }}
              disabled={!canChange}
              accessibilityLabel={HOME_ARRANGE.place(name, i + 1, items.length)}
              accessibilityHint={canChange ? HOME_ARRANGE.placeHint : undefined}
              android_ripple={{ color: theme.colors["surface.subtle"] }}
              style={({ pressed }) => [styles.name, pressedStyle(pressed, Platform.OS)]}
              testID={`${id}-choose`}
              onPress={() => onChoose(key)}
            >
              <IconTile name={icon} tone={tone} size={32} growWithText={false} />
              <Text textStyle="label.md" style={styles.words}>
                {name}
              </Text>
            </Pressable>
            {canChange ? (
              <Pressable
                accessibilityLabel={HOME_ARRANGE.takeOffNamed(name)}
                android_ripple={{ color: theme.colors["surface.subtle"] }}
                style={({ pressed }) => [styles.control, pressedStyle(pressed, Platform.OS)]}
                testID={`${id}-take-off`}
                onPress={() => {
                  takenOff.current = { key, place: i };
                  onTakeOff(key);
                }}
              >
                <Icon name="eye-off" size="md" color="secondary" />
              </Pressable>
            ) : null}
          </Animated.View>
        );
      })}
    </View>
  );
}
