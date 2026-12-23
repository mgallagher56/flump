import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import { router, Stack } from "expo-router";
import { AreaGate } from "../../../src/navigation/areaGate";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { SplitCostsReading } from "../../../src/navigation/sectionPages";
import { useOpenSharedGroup } from "../../../src/navigation/sharedGroupPages";
import { useShell } from "../../../src/navigation/shell";
import { SplitCosts } from "../../../src/screens/SplitCosts/SplitCosts";

/**
 * The person's Group expenses groups, also opened by `flump://split-costs`, as web's
 * `/app/split-costs`. More's "Group expenses" opens it; in a closed area it says it is coming soon.
 */
export default function SplitCostsRoute() {
  const shell = useShell();
  const openShared = useOpenSharedGroup();
  return (
    <AreaGate pageKey="splitCosts" stacked>
      <Stack.Screen options={{ title: SPLIT_COSTS_PAGE.title }} />
      <FocusedScreen>
        <SplitCostsReading id={null}>
          <SplitCosts
            offline={shell.offline}
            onRetry={shell.retry}
            onSignOut={shell.signOut}
            onOpenShared={openShared}
            onOpenGroup={(id) => router.push({ pathname: "/split-costs/[id]", params: { id } })}
          />
        </SplitCostsReading>
      </FocusedScreen>
    </AreaGate>
  );
}
