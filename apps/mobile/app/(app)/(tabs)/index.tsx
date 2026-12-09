import { router } from "expo-router";
import { openSetupStep } from "../../../src/navigation/setupSteps";
import { NET_WORTH_SETTINGS_ROUTE, useShell } from "../../../src/navigation/shell";
import { Home } from "../../../src/screens/Home/Home";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

const openBudgetWizard = () =>
  router.navigate({ pathname: "/budget", params: { setup: "common" } });

/**
 * Home: net worth, the two-figure strip and the check-in row (S5, S5b). Restored without reaching Flump, Home shows the saved figures with
 * their age (S7), or says it is offline with Try again while the other tabs stay usable.
 */
export default function HomeTab() {
  const shell = useShell();
  return (
    <OfflineReading>
      <Home
        onSignOut={shell.signOut}
        onOpenCheckIn={() => router.push("/check-in")}
        onOpenHistory={() => router.push("/accounts/history")}
        onChangeWhatCounts={() => router.push(NET_WORTH_SETTINGS_ROUTE)}
        onAddAccount={() => router.push("/accounts/new")}
        onAddEstimate={() => router.push({ pathname: "/accounts/new", params: { estimate: "1" } })}
        onAddBudget={openBudgetWizard}
        onAddSpending={openBudgetWizard}
        onOpenSetupStep={openSetupStep}
        marketingOrigin={shell.marketingOrigin}
      />
    </OfflineReading>
  );
}
