import { Stack } from "expo-router";
import { useCallback } from "react";
import { HEADER } from "../../src/copy/onboarding";
import { useOpenTab } from "../../src/navigation/openTab";
import { useShell } from "../../src/navigation/shell";
import { Onboarding } from "../../src/screens/Onboarding/Onboarding";

/**
 * Setting up Flump (E12 S15): Finish opens Home, or the Budget tab's setup wizard; "Save and exit"
 * returns to Home, which offers "Finish setting up"; a finished setup is never shown again. Each
 * goes back to the one set of tabs beneath (`useOpenTab`), never a second copy on top.
 */
export default function OnboardingRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const home = useCallback(() => openTab("/"), [openTab]);
  return (
    <>
      <Stack.Screen options={{ title: HEADER.title }} />
      <Onboarding
        offline={shell.offline}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        onFinished={(destination) =>
          destination === "budget"
            ? openTab({ pathname: "/budget", params: { setup: "common" } })
            : home()
        }
        onSavedAndExit={home}
        onAlreadyFinished={home}
      />
    </>
  );
}
