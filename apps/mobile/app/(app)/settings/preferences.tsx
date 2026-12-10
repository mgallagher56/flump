import { Stack, useLocalSearchParams } from "expo-router";
import { SETTINGS } from "../../../src/copy/settings";
import { QUICK_ACTIONS_SETTINGS_FOCUS } from "../../../src/navigation/quickActions";
import { useShell } from "../../../src/navigation/shell";
import { SettingsPreferences } from "../../../src/screens/SettingsPreferences/SettingsPreferences";

/**
 * Settings, Preferences: net worth choices, check-in day and Sections you use.
 * `?focus=net-worth` opens at the net worth choices (Home's and Accounts' "Change what counts");
 * `?focus=quick-actions` at the quick actions picker (the plus menu's "Choose quick actions").
 */
export default function SettingsPreferencesRoute() {
  const shell = useShell();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.preferences }} />
      <SettingsPreferences
        offline={shell.offline}
        onRetry={shell.retry}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        focus={
          focus === "net-worth"
            ? "netWorth"
            : focus === QUICK_ACTIONS_SETTINGS_FOCUS
              ? "quickActions"
              : undefined
        }
      />
    </>
  );
}
