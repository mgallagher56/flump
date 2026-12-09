import { useMemo } from "react";
import { Card } from "../../components/Card/Card";
import { HideAmountsSetting } from "../../components/HideAmountsSetting/HideAmountsSetting";
import { OptionList } from "../../components/OptionList/OptionList";
import { Screen } from "../../components/Screen/Screen";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { MOTION, PHONE } from "../../copy/settings";
import type { ThemePreference } from "../../device/themePreference";
import { useHideAmountsChoice } from "../../theme/hideAmounts";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme, useThemeChoice } from "../../theme/ThemeProvider/ThemeProvider";
import { AppLockRow } from "../AppLockRow/AppLockRow";
import { createStyles } from "./SettingsPhone.styles";

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "system", label: PHONE.system },
  { value: "light", label: PHONE.light },
  { value: "dark", label: PHONE.dark },
];

/**
 * Settings, This phone (E12 S9, plan 9.10; CROSS-PLATFORM X9): choices kept on this phone only.
 * The colour theme writes the same stored choice as the header's button; Hide amounts (E12 S18)
 * masks figures; Motion holds the lasting Reduce motion switch; App lock gates the app. Works
 * offline: nothing here talks to Flump.
 */
export function SettingsPhone() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { preference, setPreference } = useThemeChoice();
  const hideAmounts = useHideAmountsChoice();
  const { system, chosen, setChosen } = useMotionPreference();
  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-phone">
      <Card>
        <OptionList
          label={PHONE.themeTitle}
          hint={PHONE.themeHint}
          options={THEME_OPTIONS}
          value={preference}
          testID="settings-theme"
          onChange={setPreference}
        />
      </Card>
      {hideAmounts ? (
        <Card>
          <HideAmountsSetting value={hideAmounts.on} onChange={hideAmounts.setOn} />
        </Card>
      ) : null}
      <Card padding="sm" style={styles.motion} testID="settings-motion">
        <Text accessibilityRole="header" textStyle="label.md">
          {MOTION.title}
        </Text>
        <Switch
          label={MOTION.reduce}
          hint={system ? MOTION.systemHint : MOTION.hint}
          value={chosen}
          testID="settings-reduce-motion"
          onValueChange={setChosen}
        />
      </Card>
      <AppLockRow />
    </Screen>
  );
}
