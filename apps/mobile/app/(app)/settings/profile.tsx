import { Stack, useLocalSearchParams } from "expo-router";
import { SETTINGS } from "../../../src/copy/settings";
import { PROFILE_SETTINGS_WEB_ROUTE, useShell, webLink } from "../../../src/navigation/shell";
import { SettingsProfile } from "../../../src/screens/SettingsProfile/SettingsProfile";

/** Settings, Profile (E12 S9). `?focus=net-worth` opens it at the net worth choices (Home's link). */
export default function SettingsProfileRoute() {
  const shell = useShell();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.profile }} />
      <SettingsProfile
        offline={shell.offline}
        onRetry={shell.retry}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        website={webLink(shell, PROFILE_SETTINGS_WEB_ROUTE)}
        focus={focus === "net-worth" ? "netWorth" : undefined}
      />
    </>
  );
}
