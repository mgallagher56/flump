import { router } from "expo-router";
import { profileEmploymentType } from "../../../src/data/profile";
import { isSelfEmployedWorkVisible } from "../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { openLogWork } from "../../../src/navigation/quickActions";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { openSetupStep } from "../../../src/navigation/setupSteps";
import { NET_WORTH_SETTINGS_ROUTE, useShell } from "../../../src/navigation/shell";
import { OPENER_PARAM } from "../../../src/navigation/sidebarNav";
import { Home } from "../../../src/screens/Home/Home";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

const openBudgetWizard = () =>
  router.navigate({ pathname: "/budget", params: { setup: "common" } });

/** The shared account pages Home opens are Home's in the sidebar (`sidebarPlace`). */
const FROM_HOME = { [OPENER_PARAM]: "home" } as const;

/**
 * Home: net worth, the two-figure strip, the check-in row (S5, S5b) and, for people who work for
 * themselves, the "Log work" row. Restored without reaching Flump, Home shows the saved figures with
 * their age (S7), or says it is offline with Try again while the other tabs stay usable.
 */
export default function HomeTab() {
  const shell = useShell();
  const { profile, features } = usePhoneTabs();
  const showsLogWork = isSelfEmployedWorkVisible(profile.data?.enabledPages, {
    selfEmployed: profileEmploymentType(profile.data) === "self-employed",
    features,
    country: profile.data?.country,
  });
  // In front or not: a kept account change is said by the page in front only (`FocusedScreen`).
  return (
    <FocusedScreen>
      <OfflineReading>
        <Home
          onSignOut={shell.signOut}
          onOpenCheckIn={() => router.push("/check-in")}
          onOpenHistory={() => router.push({ pathname: "/accounts/history", params: FROM_HOME })}
          onOpenAccounts={() => router.navigate("/accounts")}
          onChangeWhatCounts={() => router.push(NET_WORTH_SETTINGS_ROUTE)}
          onAddAccount={() => router.push({ pathname: "/accounts/new", params: FROM_HOME })}
          onAddEstimate={() =>
            router.push({ pathname: "/accounts/new", params: { estimate: "1", ...FROM_HOME } })
          }
          onAddBudget={openBudgetWizard}
          onAddSpending={openBudgetWizard}
          onOpenSetupStep={openSetupStep}
          onLogWork={showsLogWork ? openLogWork : undefined}
          marketingOrigin={shell.marketingOrigin}
        />
      </OfflineReading>
    </FocusedScreen>
  );
}
