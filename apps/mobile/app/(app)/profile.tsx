import { Stack } from "expo-router";
import { SETTINGS } from "../../src/copy/settings";
import { ProfileSettingsPage } from "../../src/navigation/settingsPages";

/**
 * Profile: who you are and your money basics (name, pay, tax region, year of birth and partner
 * mode). Reached from More's top Profile row and `flump://settings/profile`.
 */
export default function ProfileRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.profile }} />
      <ProfileSettingsPage />
    </>
  );
}
