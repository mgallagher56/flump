import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { useEffect, useMemo, useState } from "react";
import { Animated, Platform, View } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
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
import { DragTouch } from "./dragTouch";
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
  /** The row that takes its place then says so. With none left, whoever draws the list does. */
  onTakeOff: (key: string) => void;
}

/**
 * Everything on Home as short rows, so one drag by the handle can carry a card or chart past all
 * the others. The handle is for a finger only: a screen reader and a keyboard use the row's button.
 */
export function ArrangeList({ items, onMove, onChoose, onTakeOff }: ArrangeListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The one last taken off, until something else is done here.
  const [taken, setTaken] = useState<{ key: string; name: string; place: number } | null>(null);
  const { lifted, drags } = useRowDrag({
    keys: items.map(({ key }) => key),
    gap: theme.spacing["2"],
    onDrop: (key, to) => {
      setTaken(null);
      onMove(key, to);
    },
  });
  // The button pressed goes with its row, so a screen reader moves to the row that takes its place.
  // That row says what was taken off: an announcement would be cut short by the move.
  const isGone = taken !== null && !items.some(({ key }) => key === taken.key);
  const next = isGone ? items[Math.min(taken.place, items.length - 1)]?.key : undefined;
  const { target, focusTarget } = useFocusAfterDraw<PressableRef>({ alreadyShown: true });
  useEffect(() => {
    if (next !== undefined) {
      focusTarget();
    }
  }, [next, taken, focusTarget]);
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
              <DragTouch style={styles.handle}>
                <View
                  {...SAID_BY_CHART}
                  {...drags.handlersFor(key)}
                  style={[styles.control, styles.grip]}
                  testID={`${id}-handle`}
                >
                  <Icon name="grip-vertical" size="md" color="secondary" />
                </View>
              </DragTouch>
            ) : (
              <View style={styles.control} />
            )}
            <Pressable
              ref={key === next ? target : undefined}
              disabled={!canChange}
              accessibilityLabel={`${key === next && taken ? `${HOME_ARRANGE.taken(taken.name)} ` : ""}${HOME_ARRANGE.place(name, i + 1, items.length)}`}
              accessibilityHint={canChange ? HOME_ARRANGE.placeHint : undefined}
              android_ripple={{ color: theme.colors["surface.subtle"] }}
              style={({ pressed }) => [styles.name, pressedStyle(pressed, Platform.OS)]}
              testID={`${id}-choose`}
              onPress={() => {
                setTaken(null);
                onChoose(key);
              }}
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
                  setTaken({ key, name, place: i });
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
