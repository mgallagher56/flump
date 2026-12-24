import { SETTINGS } from "@flump/copy/settings";
import { Redirect, Stack } from "expo-router";
import { PlanSettingsPage, usePlanArea } from "../../../src/navigation/settingsPages";

export default function SettingsPlanRoute() {
  const { open, waiting } = usePlanArea();
  if (!open && !waiting) {
    return <Redirect href="/settings" />;
  }
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.plan }} />
      <PlanSettingsPage />
    </>
  );
}
