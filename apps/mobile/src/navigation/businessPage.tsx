import { Tabs } from "expo-router";
import { Business } from "../screens/Business/Business";
import type { BusinessProps } from "../screens/Business/Business";
import { AreaGate } from "./areaGate";
import { FocusedScreen } from "./screenFocus";
import { useShell } from "./shell";

/** One of the business's pages in its tab. In a closed area it says it is coming soon. */
export function BusinessTab({ page }: Pick<BusinessProps, "page">) {
  const shell = useShell();
  return (
    <AreaGate pageKey="business" stacked>
      <FocusedScreen>
        <Business
          page={page}
          offline={shell.offline}
          onRetry={shell.retry}
          onSignOut={shell.signOut}
          header={(title) => <Tabs.Screen options={{ title }} />}
        />
      </FocusedScreen>
    </AreaGate>
  );
}
