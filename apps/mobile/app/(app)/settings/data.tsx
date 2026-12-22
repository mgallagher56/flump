import { SETTINGS } from "@flump/copy/settings";
import { Stack } from "expo-router";
import { DataSettingsPage } from "../../../src/navigation/settingsPages";

/**
 * Settings, Data (E12 S9): Download your data, Delete your financial data (S15), Delete your
 * account and the legal pages.
 */
export default function SettingsDataRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.data }} />
      <DataSettingsPage />
    </>
  );
}
