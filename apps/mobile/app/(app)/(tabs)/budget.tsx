import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect } from "react";
import { AreaGate, useAreaClosed } from "../../../src/navigation/areaGate";
import { learnGuidePath } from "../../../src/navigation/learnItems";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { BUDGET_WEB_ROUTE, useShell, webLink } from "../../../src/navigation/shell";
import { Budget } from "../../../src/screens/Budget/Budget";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * Budget (E12 S10): web's Budget page for the same rows, with the editing core for the person's
 * own entries and the setup wizard (S15). Restored without reaching Flump, it shows the saved
 * figures with their age and no editing (S7), or says so with Try again, as Home does.
 * `?setup=common`, from setup's "Finish and add common budget items" or Home's Budget card, opens the
 * wizard once. `?add=`, from the "Add an expense" quick action (a fresh value each time), opens the
 * add sheet on everyday expenses once.
 */
export default function BudgetTab() {
  const shell = useShell();
  const { setup, add } = useLocalSearchParams<{ setup?: string; add?: string }>();
  const forgetSetup = useCallback(() => router.setParams({ setup: undefined }), []);
  const forgetAdd = useCallback(() => router.setParams({ add: undefined }), []);
  // Restored offline the page may be the Offline screen, which cannot act on the request: drop it
  // so it never opens unexpectedly once the connection is back. Through this screen's navigation,
  // as the imperative router is not ready yet at a launch.
  // Also while Budget is not open yet (rollout flags), which shows Coming soon instead.
  const closed = useAreaClosed("budget");
  const dropRequests = shell.offline || closed;
  const navigation = useNavigation<{
    setParams: (params: { setup?: string; add?: string }) => void;
  }>();
  useEffect(() => {
    if (dropRequests && setup !== undefined) {
      navigation.setParams({ setup: undefined });
    }
  }, [dropRequests, setup, navigation]);
  useEffect(() => {
    if (dropRequests && add !== undefined) {
      navigation.setParams({ add: undefined });
    }
  }, [dropRequests, add, navigation]);
  return (
    <AreaGate pageKey="budget">
      <OfflineReading>
        <FocusedScreen>
          <Budget
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            onOpenAccounts={() => router.navigate("/accounts")}
            onOpenMortgage={() =>
              router.push({ pathname: "/page/[key]", params: { key: "mortgage" } })
            }
            onAddSalary={() => router.navigate({ pathname: "/pay", params: { edit: "1" } })}
            onOpenGuide={(slug) => router.push(learnGuidePath(slug))}
            openWizard={setup === "common"}
            onWizardOpened={forgetSetup}
            addRequest={add}
            onAddHandled={forgetAdd}
            links={{
              budget: webLink(shell, BUDGET_WEB_ROUTE),
            }}
          />
        </FocusedScreen>
      </OfflineReading>
    </AreaGate>
  );
}
