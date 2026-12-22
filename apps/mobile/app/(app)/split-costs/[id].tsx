import { SPLIT_COSTS_PAGE } from "@flump/copy/splitCosts";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { AreaGate } from "../../../src/navigation/areaGate";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { SplitCostsReading } from "../../../src/navigation/sectionPages";
import { useShell } from "../../../src/navigation/shell";
import { SplitGroup } from "../../../src/screens/SplitGroup/SplitGroup";

const openGroups = () => (router.canGoBack() ? router.back() : router.replace("/split-costs"));

/**
 * One group, also opened by `flump://split-costs/<id>`. Back goes to the list; a link that opened
 * it cold has no list under it, so it opens the list in its place.
 */
export default function SplitGroupRoute() {
  const shell = useShell();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  return (
    <AreaGate pageKey="splitCosts" stacked>
      <Stack.Screen options={{ title: SPLIT_COSTS_PAGE.title }} />
      <FocusedScreen>
        <SplitCostsReading id={id}>
          <SplitGroup
            key={id}
            id={id}
            offline={shell.offline}
            onRetry={shell.retry}
            onSignOut={shell.signOut}
            onOpenList={openGroups}
            webAppOrigin={shell.webAppOrigin}
          />
        </SplitCostsReading>
      </FocusedScreen>
    </AreaGate>
  );
}
