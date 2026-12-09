import { router, Stack } from "expo-router";
import { SETTINGS } from "../../../src/copy/settings";
import { useShell } from "../../../src/navigation/shell";
import { DataSettings } from "../../../src/screens/DataSettings/DataSettings";

/**
 * Settings, Data (E12 S9): Download your data, Delete your financial data (S15), Delete your
 * account and the legal pages.
 */
export default function SettingsDataRoute() {
  const shell = useShell();
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.data }} />
      <DataSettings
        offline={shell.offline}
        marketingOrigin={shell.marketingOrigin}
        onOpenDelete={() => router.push("/settings/delete-account")}
        onOpenReset={() => router.push("/settings/reset-data")}
      />
    </>
  );
}
