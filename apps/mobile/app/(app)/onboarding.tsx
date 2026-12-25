import type { SettingsSwitchKey } from "@flump/api-contract";
import { HEADER } from "@flump/copy/onboarding";
import { router, Stack, useNavigation } from "expo-router";
import type { Href } from "expo-router";
import { useCallback } from "react";
import { useOpenTab } from "../../src/navigation/openTab";
import { FocusedScreen } from "../../src/navigation/screenFocus";
import { aiServerAddress } from "../../src/navigation/serverAddress";
import { useShell } from "../../src/navigation/shell";
import { Onboarding } from "../../src/screens/Onboarding/Onboarding";

/** Where each area someone can go straight to opens (web's `STRAIGHT_IN_ROUTE`). */
const STRAIGHT_IN_ROUTE: Partial<Readonly<Record<SettingsSwitchKey, Href>>> = {
  splitCosts: "/split-costs",
};

/**
 * Setting up Flump (E12 S15): Finish opens Home; "Save and exit"
 * returns to Home, which offers "Finish setting up"; a finished setup is never shown again. Each
 * goes back to the one set of tabs beneath (`useOpenTab`), never a second copy on top.
 */
export default function OnboardingRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const navigation = useNavigation();
  const home = useCallback(() => openTab("/"), [openTab]);
  return (
    <FocusedScreen>
      <Stack.Screen options={{ title: HEADER.title }} />
      <Onboarding
        offline={shell.offline}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        onFinished={home}
        onGoStraightTo={(area) => {
          // Left with Back while it saved: the person is on another page now, so nothing opens.
          if (!navigation.isFocused()) {
            return false;
          }
          // In set-up's place, so Back from it goes to Home.
          const route = STRAIGHT_IN_ROUTE[area];
          if (route) {
            router.replace(route);
          } else {
            home();
          }
          return true;
        }}
        onSavedAndExit={home}
        onAlreadyFinished={home}
        onLeave={() => (router.canGoBack() ? router.back() : home())}
        address={aiServerAddress(shell.apiBaseUrl)}
        onRetry={shell.retry}
        onOpenImports={() => router.push("/imports")}
        onOpenHistory={() => router.push("/accounts/history")}
        header={(shown) => <Stack.Screen options={{ headerShown: shown }} />}
      />
    </FocusedScreen>
  );
}
