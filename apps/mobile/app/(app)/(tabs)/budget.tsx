import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect } from "react";
import { BUDGET_WEB_ROUTE, useShell, webLink } from "../../../src/navigation/shell";
import { Budget } from "../../../src/screens/Budget/Budget";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * Budget (E12 S10): web's Budget page for the same rows, with the editing core for the person's
 * own entries and the setup wizard (S15). Restored without reaching Flump, it shows the saved
 * figures with their age and no editing (S7), or says so with Try again, as Home does.
 * `?setup=common`, from setup's "Finish and add common budget items" or Home's strip, opens the
 * wizard once.
 */
export default function BudgetTab() {
  const shell = useShell();
  const { setup } = useLocalSearchParams<{ setup?: string }>();
  const forgetSetup = useCallback(() => router.setParams({ setup: undefined }), []);
  // Restored offline the page may be the Offline screen, which cannot act on the request: drop it
  // so it never opens unexpectedly once the connection is back. Through this screen's navigation,
  // as the imperative router is not ready yet at a launch.
  const navigation = useNavigation<{ setParams: (params: { setup?: string }) => void }>();
  useEffect(() => {
    if (shell.offline && setup !== undefined) {
      navigation.setParams({ setup: undefined });
    }
  }, [shell.offline, setup, navigation]);
  return (
    <OfflineReading>
      <Budget
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        onOpenAccounts={() => router.navigate("/accounts")}
        onOpenMortgage={() => router.push({ pathname: "/page/[key]", params: { key: "mortgage" } })}
        onAddSalary={() => router.navigate({ pathname: "/pay", params: { edit: "1" } })}
        openWizard={setup === "common"}
        onWizardOpened={forgetSetup}
        links={{
          budget: webLink(shell, BUDGET_WEB_ROUTE),
        }}
      />
    </OfflineReading>
  );
}
