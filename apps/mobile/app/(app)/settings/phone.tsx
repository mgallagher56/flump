import { SETTINGS } from "@flump/copy/settings";
import { Stack } from "expo-router";
import { PhoneSettingsPage } from "../../../src/navigation/settingsPages";

export default function SettingsPhoneRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.phone }} />
      <PhoneSettingsPage />
    </>
  );
}
