import { useMemo } from "react";
import { Platform, View } from "react-native";
import { tabPosition } from "../../copy/navigation";
import { PHONE, THEME_SWITCH } from "../../copy/settings";
import type { ThemePreference } from "../../device/themePreference";
import type { IconName } from "../../navigation/navItems";
import { useTheme, useThemeChoice } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./ThemeSwitch.styles";

/** Web's segmented `ThemeToggle`: its order, icons (Monitor, Sun, Moon) and names. */
const CHOICES: ReadonlyArray<{
  value: ThemePreference;
  icon: IconName;
  label: string;
}> = [
  { value: "system", icon: "monitor", label: THEME_SWITCH.system },
  { value: "light", icon: "sun", label: THEME_SWITCH.light },
  { value: "dark", icon: "moon", label: THEME_SWITCH.dark },
];

export interface ThemeSwitchProps {
  /** Each choice's test id is `<testID>-<value>`. */
  testID?: string;
}

/**
 * The colour theme switch in the menu (More on a phone, the sidebar on a tablet), in place of the
 * header's old theme button: "Colour theme" and web's segmented `ThemeToggle`, three 48 point icon
 * segments (System, Light, Dark) as a radio group, the chosen one raised. It reads and writes the
 * one stored choice (`useThemeChoice`), the same as Settings, This phone. The segments sit beside
 * the words where they fit and drop under them where they do not (the sidebar, large text).
 */
export function ThemeSwitch({ testID = "theme-switch" }: ThemeSwitchProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { preference, setPreference } = useThemeChoice();
  return (
    <View style={styles.row} testID={testID}>
      {/* The group carries the name for a screen reader, so the words are read once. */}
      <Text
        textStyle="label.md"
        wholeWords
        style={styles.label}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {PHONE.themeTitle}
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={PHONE.themeTitle}
        style={styles.track}
        testID={`${testID}-track`}
      >
        {CHOICES.map((choice, index) => {
          const chosen = choice.value === preference;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityLabel={choice.label}
              accessibilityHint={tabPosition(index + 1, CHOICES.length)}
              accessibilityState={{ checked: chosen }}
              testID={`${testID}-${choice.value}`}
              android_ripple={{ color: theme.colors["surface.subtle"] }}
              style={({ pressed }) => [
                styles.segment,
                chosen ? styles.segmentChosen : null,
                pressedStyle(pressed, Platform.OS),
              ]}
              onPress={() => {
                if (!chosen) {
                  setPreference(choice.value);
                }
              }}
            >
              <Icon
                name={choice.icon}
                color={chosen ? "primary" : "secondary"}
                testID={`${testID}-${choice.value}-icon`}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
