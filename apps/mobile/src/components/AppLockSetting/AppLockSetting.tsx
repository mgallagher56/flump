import { APP_LOCK } from "@flump/copy/accountData";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { createStyles } from "./AppLockSetting.styles";

/**
 * App lock on the This phone page (E12 S9): says it is always on and when it asks. There is no
 * switch, as in a bank's app (owner, 23 December 2026). It is a screen gate on this phone, and its
 * words never call it encryption or a protection of the account. On Android it also says
 * screenshots are off (the lock sets FLAG_SECURE there; iOS keeps its cover instead).
 */
export function AppLockSetting() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID="settings-app-lock">
      <Text accessibilityRole="header" textStyle="label.md">
        {APP_LOCK.label}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {APP_LOCK.body}
      </Text>
      {Platform.OS === "android" ? (
        <Text textStyle="body.sm" color="secondary">
          {APP_LOCK.screenshotsOff}
        </Text>
      ) : null}
    </View>
  );
}
