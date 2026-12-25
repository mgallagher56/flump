import { PHONE, THEME_SWITCH } from "@flump/copy/settings";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { tabPosition } from "../../copy/navigation";
import type { ThemePreference } from "../../device/themePreference";
import type { IconName } from "../../navigation/navItems";
import { useTheme, useThemeChoice } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Icon } from "../Icon/Icon";
import { Pressable } from "../Pressable/Pressable";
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
 * header's old theme button: web's segmented `ThemeToggle`, three icons (System, Light, Dark)
 * as a radio group, the chosen one raised. The icons say what it is, so its name is for screen
 * readers alone, and it is drawn at the size of the rows' icons inside 48 point targets (owner,
 * 25 December 2026). It reads and writes the one stored choice (`useThemeChoice`), the same as
 * Settings, This phone.
 */
export function ThemeSwitch({ testID = "theme-switch" }: ThemeSwitchProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { preference, setPreference } = useThemeChoice();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={PHONE.themeTitle}
      style={styles.group}
      testID={testID}
    >
      <View style={styles.track} testID={`${testID}-track`} />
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
            style={({ pressed }) => [styles.target, pressedStyle(pressed, Platform.OS)]}
            android_ripple={{ color: theme.colors["surface.subtle"] }}
            onPress={() => {
              if (!chosen) {
                setPreference(choice.value);
              }
            }}
          >
            <View
              style={[styles.segment, chosen ? styles.segmentChosen : null]}
              testID={`${testID}-${choice.value}-face`}
            >
              <Icon
                name={choice.icon}
                size="sm"
                color={chosen ? "primary" : "secondary"}
                testID={`${testID}-${choice.value}-icon`}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
