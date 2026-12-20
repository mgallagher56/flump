import { router, Stack, useNavigation } from "expo-router";
import { useCallback } from "react";
import { SETTINGS } from "../../../src/copy/settings";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import {
  DataSettingsPage,
  PreferencesSettingsPage,
  ProfileSettingsPage,
  SecuritySettingsPage,
} from "../../../src/navigation/settingsPages";
import { Settings } from "../../../src/screens/Settings/Settings";
import type { SettingsPageKey, SettingsPaneKey } from "../../../src/screens/Settings/Settings";
import { SettingsPhone } from "../../../src/screens/SettingsPhone/SettingsPhone";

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

/** The page a row shows beside the list on a wide page: the same page its own route opens. */
function settingsPane(key: SettingsPaneKey) {
  switch (key) {
    case "profile":
      return <ProfileSettingsPage inPane />;
    case "preferences":
      return <PreferencesSettingsPage />;
    case "phone":
      return <SettingsPhone />;
    case "security":
      return <SecuritySettingsPage />;
    case "data":
      return <DataSettingsPage />;
  }
}

/**
 * Settings (E12 S9): More's Settings row and `flump://page/settings` open this list. On a wide page
 * (840 and more) the list sits beside the picked page (tablet plan, piece 3).
 */
export default function SettingsRoute() {
  const navigation = useNavigation();
  // A page opened while Settings is not in view (the window narrowing under a page pushed from a
  // pane) would land on top of the wrong page.
  const open = useCallback(
    (key: SettingsPageKey) => {
      if (navigation.isFocused()) {
        openSettings(key);
      }
    },
    [navigation],
  );
  return (
    <FocusedScreen>
      <Stack.Screen options={{ title: SETTINGS.title }} />
      <Settings onOpen={open} pane={settingsPane} />
    </FocusedScreen>
  );
}
