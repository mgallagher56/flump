import { router, Stack } from "expo-router";
import { SETTINGS } from "../../src/copy/settings";
import { useOpenTab } from "../../src/navigation/openTab";
import { PROFILE_SETTINGS_WEB_ROUTE, useShell, webLink } from "../../src/navigation/shell";
import { SettingsProfile } from "../../src/screens/SettingsProfile/SettingsProfile";

/**
 * Profile: who you are and your money basics (name, pay, tax region, year of birth and partner
 * mode). Reached from More's top Profile row and `flump://settings/profile`.
 */
export default function ProfileRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.profile }} />
      <SettingsProfile
        offline={shell.offline}
        onRetry={shell.retry}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        website={webLink(shell, PROFILE_SETTINGS_WEB_ROUTE)}
        onEditPayDetails={() => openTab({ pathname: "/pay", params: { edit: "1" } })}
        onOpenSettings={() => router.push("/settings")}
      />
    </>
  );
}
