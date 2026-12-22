import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./HideAmountsSetting.styles";

export interface HideAmountsSettingProps {
  /** On or off, as chosen. */
  value: boolean;
  /** Changes it at once: nothing is asked and nothing goes to Flump. */
  onChange: (next: boolean) => void;
}

/**
 * Hide amounts on the This phone page (E12 S18): one switch, off by default, between the colour
 * theme and app lock. Its hint says what it hides (the figures on Home and Accounts) and what stays
 * readable. On Android it also says screenshots are off and the app switcher card is blank while it
 * is on (the screen capture guard sets FLAG_SECURE there; iOS keeps its switcher cover instead).
 */
export function HideAmountsSetting({ value, onChange }: HideAmountsSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base}>
      <Switch
        label={HIDE_AMOUNTS.label}
        hint={HIDE_AMOUNTS.hint}
        value={value}
        testID="hide-amounts-switch"
        onValueChange={onChange}
      />
      {Platform.OS === "android" ? (
        <Text textStyle="body.sm" color="secondary">
          {HIDE_AMOUNTS.screenshotsOff}
        </Text>
      ) : null}
    </View>
  );
}
