import { SETTINGS } from "@flump/copy/settings";
import { Stack } from "expo-router";
import { HouseholdSettingsPage } from "../../../src/navigation/settingsPages";

/** Settings, Household (E34): who the household is with, and leaving it. */
export default function SettingsHouseholdRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.household }} />
      <HouseholdSettingsPage />
    </>
  );
}
