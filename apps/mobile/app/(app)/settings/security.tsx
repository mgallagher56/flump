import { SETTINGS } from "@flump/copy/settings";
import { Stack } from "expo-router";
import { SecuritySettingsPage } from "../../../src/navigation/settingsPages";

export default function SettingsSecurityRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.security }} />
      <SecuritySettingsPage />
    </>
  );
}
