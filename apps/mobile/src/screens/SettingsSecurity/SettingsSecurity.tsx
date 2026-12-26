import { SECURITY } from "@flump/copy/settings";
import { Linking } from "react-native";
import { AppLockSetting } from "../../components/AppLockSetting/AppLockSetting";
import type { AppLockSettingProps } from "../../components/AppLockSetting/AppLockSetting";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import type { WebLink } from "../../navigation/shell";

export interface SettingsSecurityProps {
  offline: boolean;
  changePassword: WebLink;
  appLock: AppLockSettingProps | null;
}

/**
 * Profile, Security: the app lock, which works offline, and Change password, which opens the website
 * in the system browser. The app never shows or takes a password (coordinator, 27 November 2026).
 * The sign-in email is on Profile itself.
 */
export function SettingsSecurity({ offline, changePassword, appLock }: SettingsSecurityProps) {
  return (
    <Screen edges={["right", "bottom", "left"]} testID="settings-security">
      {appLock ? (
        <Card>
          <AppLockSetting {...appLock} />
        </Card>
      ) : null}
      <Card>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {SECURITY.title}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {offline ? SECURITY.offline : SECURITY.changePasswordLine}
        </Text>
        <Button
          label={changePassword.exact ? SECURITY.changePassword : OPEN_FLUMP_WEBSITE}
          accessibilityLabel={websiteButtonName(changePassword, SECURITY.changePassword)}
          variant="secondary"
          accessibilityRole="link"
          disabled={offline}
          testID="settings-change-password"
          onPress={() => void Linking.openURL(changePassword.url)}
        />
      </Card>
    </Screen>
  );
}
