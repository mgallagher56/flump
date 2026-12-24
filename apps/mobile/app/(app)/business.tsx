import { Stack } from "expo-router";
import { AreaGate } from "../../src/navigation/areaGate";
import { FocusedScreen } from "../../src/navigation/screenFocus";
import { useShell } from "../../src/navigation/shell";
import { Business } from "../../src/screens/Business/Business";

/**
 * What the person's company pays for, also opened by `flump://business`, as web's `/app/business`.
 * More's "Business" opens it; in a closed area it says it is coming soon.
 */
export default function BusinessRoute() {
  const shell = useShell();
  return (
    <AreaGate pageKey="business" stacked>
      <FocusedScreen>
        <Business
          offline={shell.offline}
          onRetry={shell.retry}
          onSignOut={shell.signOut}
          header={(title) => <Stack.Screen options={{ title }} />}
        />
      </FocusedScreen>
    </AreaGate>
  );
}
