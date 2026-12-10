import { router } from "expo-router";
import { profileEmploymentType } from "../../../src/data/profile";
import { isSelfEmployedWorkVisible } from "../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { openSetupStep } from "../../../src/navigation/setupSteps";
import { NET_WORTH_SETTINGS_ROUTE, useShell } from "../../../src/navigation/shell";
import { Home } from "../../../src/screens/Home/Home";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * Work log and invoicing, opened at its add sheet (Home's "Log work", web's `#log-work`). A fresh
 * `log` each press, so the page kept mounted as a tab opens the sheet again.
 */
const openLogWork = () =>
  router.push({ pathname: "/page/[key]", params: { key: "invoicing", log: String(Date.now()) } });

const openBudgetWizard = () =>
  router.navigate({ pathname: "/budget", params: { setup: "common" } });

/**
 * Home: net worth, the two-figure strip, the check-in row (S5, S5b) and, for people who work for
 * themselves, the "Log work" row. Restored without reaching Flump, Home shows the saved figures with
 * their age (S7), or says it is offline with Try again while the other tabs stay usable.
 */
export default function HomeTab() {
  const shell = useShell();
  const { profile } = usePhoneTabs();
  const showsLogWork = isSelfEmployedWorkVisible(profile.data?.enabledPages, {
    selfEmployed: profileEmploymentType(profile.data) === "self-employed",
  });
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
        onLogWork={showsLogWork ? openLogWork : undefined}
        marketingOrigin={shell.marketingOrigin}
      />
    </OfflineReading>
  );
}
