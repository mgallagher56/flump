import { router, Stack } from "expo-router";
import { SETTINGS } from "../../../src/copy/settings";
import { SECURITY_SETTINGS_WEB_ROUTE, useShell, webLink } from "../../../src/navigation/shell";
import { SettingsSecurity } from "../../../src/screens/SettingsSecurity/SettingsSecurity";

/** Settings, Security (E12 S9, S16): account email, Change password on website, and Connect AI. */
export default function SettingsSecurityRoute() {
  const shell = useShell();
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.security }} />
      <SettingsSecurity
        offline={shell.offline}
        changePassword={webLink(shell, SECURITY_SETTINGS_WEB_ROUTE)}
        onOpenConnectAi={() =>
          router.push({ pathname: "/page/[key]", params: { key: "connectAi" } })
        }
      />
    </>
  );
}
