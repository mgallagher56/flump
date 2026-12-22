import { SETTINGS } from "@flump/copy/settings";
import { Stack } from "expo-router";
import { SecuritySettingsPage } from "../../../src/navigation/settingsPages";

/** Settings, Security (E12 S9, S16): account email, Change password on website, your plan, and Connect AI. */
export default function SettingsSecurityRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.security }} />
      <SecuritySettingsPage />
    </>
  );
}
