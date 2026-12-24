import { SETTINGS } from "@flump/copy/settings";
import { router, Stack, useNavigation } from "expo-router";
import { useCallback } from "react";
import { isPageInClosedArea } from "../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import {
  DataSettingsPage,
  HouseholdSettingsPage,
  PhoneSettingsPage,
  PlanSettingsPage,
  PreferencesSettingsPage,
  ProfileSettingsPage,
  SecuritySettingsPage,
  WhatYouUsePage,
  useHouseholdListed,
  usePlanArea,
} from "../../../src/navigation/settingsPages";
import { Settings } from "../../../src/screens/Settings/Settings";
import type { SettingsPageKey, SettingsPaneKey } from "../../../src/screens/Settings/Settings";

function openSettings(key: SettingsPageKey) {
  if (key === "profile") {
    router.push("/profile");
    return;
  }
  if (key === "connectAi" || key === "whatYouUse") {
    router.push({ pathname: "/page/[key]", params: { key } });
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
    case "whatYouUse":
      return <WhatYouUsePage />;
    case "phone":
      return <PhoneSettingsPage />;
    case "security":
      return <SecuritySettingsPage />;
    case "plan":
      return <PlanSettingsPage />;
    case "household":
      return <HouseholdSettingsPage />;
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
  const household = useHouseholdListed();
  const { open: plan } = usePlanArea();
  const { features } = usePhoneTabs();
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
      <Settings
        onOpen={open}
        pane={settingsPane}
        connectAiOpen={!isPageInClosedArea("connectAi", { features })}
        household={household}
        plan={plan}
      />
    </FocusedScreen>
  );
}
