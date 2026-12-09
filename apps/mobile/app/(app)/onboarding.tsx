import { router, Stack } from "expo-router";
import { useCallback } from "react";
import { HEADER } from "../../src/copy/onboarding";
import { useShell } from "../../src/navigation/shell";
import { Onboarding } from "../../src/screens/Onboarding/Onboarding";

/**
 * Setting up Flump (E12 S15): Finish opens Home, or the Budget tab's setup wizard; "Save and exit"
 * returns to Home, which offers "Finish setting up"; a finished setup is never shown again.
 */
export default function OnboardingRoute() {
  const shell = useShell();
  const home = useCallback(() => router.replace("/"), []);
  return (
    <>
      <Stack.Screen options={{ title: HEADER.title }} />
      <Onboarding
        offline={shell.offline}
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        onFinished={(destination) =>
          destination === "budget"
            ? router.replace({ pathname: "/budget", params: { setup: "common" } })
            : router.replace("/")
        }
        onSavedAndExit={home}
        onAlreadyFinished={home}
      />
    </>
  );
}
