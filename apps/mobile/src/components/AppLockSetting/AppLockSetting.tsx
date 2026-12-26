import { APP_LOCK } from "@flump/copy/appLock";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import type { AppLockDetails } from "../../auth/deviceLock";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Text } from "../Text/Text";
import { createStyles } from "./AppLockSetting.styles";

export interface AppLockSettingProps {
  details: Pick<AppLockDetails, "biometricKind" | "biometricHardware" | "biometricsOn">;
  onChangePin: () => void;
}

/**
 * App lock on the Security page: when it asks, and Change PIN. It has no switches. The lock is always
 * on, as in a bank's app (owner, 23 December 2026), and a face or fingerprint is offered with each new
 * PIN instead, as Apple's guidelines advise against a setting for it (owner, 26 December 2026). It is
 * a screen gate on this phone, and its words never call it encryption or a protection of the account.
 * On Android it also says screenshots are off (the lock sets FLAG_SECURE there; iOS keeps its cover
 * instead).
 */
export function AppLockSetting({ details, onChangePin }: AppLockSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { biometricKind, biometricHardware, biometricsOn } = details;
  const hint = biometricKind
    ? biometricsOn
      ? null
      : APP_LOCK.biometricsNotUsed(biometricKind)
    : biometricHardware && APP_LOCK.biometricsOff(biometricHardware, biometricsOn);

  return (
    <View style={styles.base} testID="settings-app-lock">
      <Text accessibilityRole="header" textStyle="heading.sm">
        {APP_LOCK.label}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {biometricKind && biometricsOn ? APP_LOCK.bodyWith(biometricKind) : APP_LOCK.body}
      </Text>
      {hint ? (
        <Text textStyle="body.sm" color="secondary">
          {hint}
        </Text>
      ) : null}
      <Button
        label={APP_LOCK.changePin}
        accessibilityRole="link"
        variant="secondary"
        testID="settings-change-pin"
        onPress={onChangePin}
      />
      {Platform.OS === "android" ? (
        <Text textStyle="body.sm" color="secondary">
          {APP_LOCK.screenshotsOff}
        </Text>
      ) : null}
    </View>
  );
}
