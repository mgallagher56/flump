import { router, Stack } from "expo-router";
import { SETTINGS } from "../../../src/copy/settings";
import { Settings } from "../../../src/screens/Settings/Settings";
import type { SettingsPageKey } from "../../../src/screens/Settings/Settings";

function openSettings(key: SettingsPageKey) {
  if (key === "profile") {
    router.push("/profile");
    return;
  }
  if (key === "connectAi") {
    router.push({ pathname: "/page/[key]", params: { key: "connectAi" } });
    return;
  }
  router.push(`/settings/${key}`);
}

/** Settings (E12 S9): More's Settings row and `flump://page/settings` open this list. */
export default function SettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: SETTINGS.title }} />
      <Settings onOpen={openSettings} />
    </>
  );
}
