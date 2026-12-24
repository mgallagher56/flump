import { SETTINGS } from "@flump/copy/settings";
import { Stack, useLocalSearchParams } from "expo-router";
import { BIRTH_YEAR_FOCUS } from "../../src/navigation/profileRoute";
import { ProfileSettingsPage } from "../../src/navigation/settingsPages";

/**
 * Profile: who you are and your money basics (name, pay, tax region, year of birth and partner
 * mode). Reached from More's top Profile row and `flump://settings/profile`.
 * `?focus=birth-year` opens at the year of birth (Retirement's and Edit pay details' links).
 */
export default function ProfileRoute() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.profile }} />
      <ProfileSettingsPage focus={focus === BIRTH_YEAR_FOCUS ? "birthYear" : undefined} />
    </>
  );
}
