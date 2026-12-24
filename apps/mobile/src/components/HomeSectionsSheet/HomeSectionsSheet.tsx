import type { HomeSectionKey } from "@flump/api-contract";
import { HOME_SECTION, HOME_SECTIONS, moveSectionLabel, sectionMoved } from "@flump/copy/homeCards";
import { useMemo } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { BottomSheet } from "../BottomSheet/BottomSheet";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { SaveFailure } from "../SaveFailure/SaveFailure";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./HomeSectionsSheet.styles";

export interface HomeSectionsSheetProps {
  visible: boolean;
  listed: ReadonlyArray<HomeSectionKey>;
  chosen: ReadonlyArray<HomeSectionKey>;
  shown: ReadonlyArray<HomeSectionKey>;
  orderIsDefault: boolean;
  error?: string;
  onToggle: (key: HomeSectionKey) => void;
  onMove: (key: HomeSectionKey, offset: -1 | 1) => Promise<boolean>;
  onResetOrder: () => Promise<boolean>;
  onClose: () => void;
}

const MOVES = [
  { offset: -1, icon: "chevron-up", id: "up" },
  { offset: 1, icon: "chevron-down", id: "down" },
] as const;

const sayOnce = async (saved: Promise<boolean>, words: string) => {
  if (await saved) {
    AccessibilityInfo.announceForAccessibility(words);
  }
};

export function HomeSectionsSheet({
  visible,
  listed,
  chosen,
  shown,
  orderIsDefault,
  error,
  onToggle,
  onMove,
  onResetOrder,
  onClose,
}: HomeSectionsSheetProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  return (
    <BottomSheet
      visible={visible}
      title={HOME_SECTIONS.choose}
      onClose={onClose}
      notice={<SaveFailure message={error} testID="home-sections-error" />}
      testID="home-sections-sheet"
    >
      <Text color="secondary">{HOME_SECTIONS.rule}</Text>
      {listed.map((key, index) => {
        const { label, description } = HOME_SECTION[key];
        const ticked = chosen.includes(key);
        const status = ticked
          ? shown.includes(key)
            ? HOME_SECTIONS.showing
            : HOME_SECTIONS.notShowing
          : null;
        return (
          <View key={key} style={[styles.row, largeText ? styles.rowLarge : null]}>
            <View style={styles.choice}>
              <TickBox
                label={label}
                hint={status ? `${description}. ${status}.` : description}
                checked={ticked}
                testID={`home-section-${key}`}
                onChange={() => onToggle(key)}
              />
            </View>
            <View style={styles.moves}>
              {MOVES.map(({ offset, icon, id }) => {
                const inert = index + offset < 0 || index + offset >= listed.length;
                return (
                  <Pressable
                    key={id}
                    accessibilityLabel={moveSectionLabel(key, offset)}
                    disabled={inert}
                    android_ripple={{ color: theme.colors["surface.subtle"] }}
                    style={({ pressed }) => [
                      styles.move,
                      inert ? styles.inert : null,
                      pressedStyle(pressed, Platform.OS),
                    ]}
                    testID={`home-section-${key}-${id}`}
                    onPress={() =>
                      void sayOnce(
                        onMove(key, offset),
                        sectionMoved(key, index + offset + 1, listed.length),
                      )
                    }
                  >
                    <Icon name={icon} size="md" color="primary" />
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
      <Button
        label={HOME_SECTIONS.resetOrder}
        variant="ghost"
        size="sm"
        disabled={orderIsDefault}
        style={styles.reset}
        testID="home-sections-reset"
        onPress={() => void sayOnce(onResetOrder(), HOME_SECTIONS.orderReset)}
      />
    </BottomSheet>
  );
}
