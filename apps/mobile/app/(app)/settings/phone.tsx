import { SETTINGS } from "@flump/copy/settings";
import { Stack } from "expo-router";
import { SettingsPhone } from "../../../src/screens/SettingsPhone/SettingsPhone";

/** Settings, This phone (E12 S9): the colour theme and app lock, kept on this phone. */
export default function SettingsPhoneRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.phone }} />
      <SettingsPhone />
    </>
  );
}
