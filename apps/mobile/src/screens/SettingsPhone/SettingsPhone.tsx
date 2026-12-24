import { MOTION, PHONE, THEME_OPTIONS } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import { useSession } from "../../auth/SessionProvider";
import { AppLockSetting } from "../../components/AppLockSetting/AppLockSetting";
import { Card } from "../../components/Card/Card";
import { HideAmountsSetting } from "../../components/HideAmountsSetting/HideAmountsSetting";
import { ListRow } from "../../components/ListRow/ListRow";
import { OptionList } from "../../components/OptionList/OptionList";
import { Screen } from "../../components/Screen/Screen";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { WIDGET_SETTINGS_COPY } from "../../copy/homeWidgets";
import { useHideAmountsChoice } from "../../theme/hideAmounts";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme, useThemeChoice } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./SettingsPhone.styles";

export interface SettingsPhoneProps {
  /** Opens the home screen widgets' page (F4). Left out where there are none to set up. */
  onOpenWidgets?: () => void;
}

/**
 * Settings, This phone (E12 S9, plan 9.10; CROSS-PLATFORM X9): choices kept on this phone only.
 * The colour theme writes the same stored choice as the menu's switch (More, the sidebar); Hide
 * amounts (E12 S18) masks figures; Motion holds the lasting Reduce motion switch; App lock is always on and only
 * says so. Works offline: nothing here talks to Flump.
 */
export function SettingsPhone({ onOpenWidgets }: SettingsPhoneProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { preference, setPreference } = useThemeChoice();
  const appLock = useSession()?.appLock;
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
      <Card style={styles.motion} testID="settings-motion">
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
      {appLock ? (
        <Card>
          <AppLockSetting />
        </Card>
      ) : null}
      {onOpenWidgets ? (
        <Card>
          <View style={styles.row}>
            <ListRow
              label={WIDGET_SETTINGS_COPY.title}
              testID="settings-widgets-row"
              onPress={onOpenWidgets}
            />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
