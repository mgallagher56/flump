import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect } from "react";
import { AreaGate, useAreaClosed } from "../../../src/navigation/areaGate";
import { learnGuidePath } from "../../../src/navigation/learnItems";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { useShell } from "../../../src/navigation/shell";
import { Budget } from "../../../src/screens/Budget/Budget";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * Budget (E12 S10): web's Budget page for the same rows, with the editing core for the person's
 * own entries and the setup wizard (S15). Restored without reaching Flump, it shows the saved
 * figures with their age and no editing (S7), or says so with Try again, as Home does.
 * `?setup=common`, from Home's Budget card, opens the wizard once. `?add=`, from the "Add an
 * expense" quick action (a fresh value each time), opens the add sheet on everyday expenses once.
 * `?show=breathing-room`, from Savings, opens that section.
 */
export default function BudgetTab() {
  const shell = useShell();
  const { setup, add, show } = useLocalSearchParams<{
    setup?: string;
    add?: string;
    show?: string;
  }>();
  const forgetSetup = useCallback(() => router.setParams({ setup: undefined }), []);
  const forgetAdd = useCallback(() => router.setParams({ add: undefined }), []);
  const forgetShow = useCallback(() => router.setParams({ show: undefined }), []);
  // Restored offline the page may be the Offline screen, which cannot open a form: drop that request
  // so it never opens unexpectedly once the connection is back. Through this screen's navigation,
  // as the imperative router is not ready yet at a launch.
  // Also while Budget is not open yet (rollout flags), which shows Coming soon instead.
  const closed = useAreaClosed("budget");
  const dropRequests = shell.offline || closed;
  const navigation = useNavigation<{
    setParams: (params: { setup?: string; add?: string; show?: string }) => void;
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
    if (closed && show !== undefined) {
      navigation.setParams({ show: undefined });
    }
  }, [dropRequests, closed, add, show, navigation]);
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
            onOpenAccount={(id) => router.push({ pathname: "/accounts/[id]", params: { id } })}
            onAddSalary={() => router.navigate({ pathname: "/pay", params: { edit: "1" } })}
            onOpenGuide={(slug) => router.push(learnGuidePath(slug))}
            onOpenYearPlan={() =>
              router.push({ pathname: "/page/[key]", params: { key: "yearPlan" } })
            }
            onOpenPlans={() => router.push("/plan-a-change")}
            openWizard={setup === "common"}
            onWizardOpened={forgetSetup}
            addRequest={add}
            onAddHandled={forgetAdd}
            showRequest={show}
            onShown={forgetShow}
          />
        </FocusedScreen>
      </OfflineReading>
    </AreaGate>
  );
}
