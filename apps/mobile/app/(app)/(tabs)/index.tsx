import type { HomeCardKey } from "@flump/copy/homeCards";
import { taxYearToParam } from "@flump/finance-engine/self-assessment";
import { router } from "expo-router";
import { profileEmploymentType } from "../../../src/data/profile";
import { clearViewState } from "../../../src/features/clear-view/clearViewState";
import { useOpensTour } from "../../../src/features/intro/useOpensTour";
import { openSelfAssessmentSource } from "../../../src/features/tax/openSelfAssessmentSource";
import { useOpenPage } from "../../../src/navigation/openPage";
import { useOpenTab } from "../../../src/navigation/openTab";
import { isPageShown } from "../../../src/navigation/pageSwitches";
import { usePhoneTabs } from "../../../src/navigation/phoneTabs";
import {
  ADD_ACCOUNT_TYPE,
  openAddAccount,
  openLogWork,
} from "../../../src/navigation/quickActions";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { aiServerAddress } from "../../../src/navigation/serverAddress";
import { openSetupStep } from "../../../src/navigation/setupSteps";
import { useShell } from "../../../src/navigation/shell";
import { OPENER_PARAM } from "../../../src/navigation/sidebarNav";
import { ClearView } from "../../../src/screens/ClearView/ClearView";
import { Home } from "../../../src/screens/Home/Home";
import type { OpenHomeCard, OpenHomeExtraCard } from "../../../src/screens/Home/HomeBoard";
import { Loading } from "../../../src/screens/Loading/Loading";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

const openBudgetWizard = () =>
  router.navigate({ pathname: "/budget", params: { setup: "common" } });

const ADD_TYPE: Partial<Record<HomeCardKey, string>> = {
  debt: ADD_ACCOUNT_TYPE.debt,
  savings: ADD_ACCOUNT_TYPE.savings,
  pension: ADD_ACCOUNT_TYPE.pensionPot,
  mortgage: ADD_ACCOUNT_TYPE.mortgage,
};

/** The shared account pages Home opens are Home's in the sidebar (`sidebarPlace`). */
const FROM_HOME = { [OPENER_PARAM]: "home" } as const;

/** The page each added card opens, by its key in the app's own list of pages. */
const EXTRA_CARD_PAGE = {
  income: "takeHome",
  budget: "budget",
  yearPlan: "yearPlan",
  savings: "savings",
  accounts: "accounts",
  retirement: "retirement",
  workLog: "invoicing",
  selfAssessment: "tax",
} as const;

const addAccount = () => router.push({ pathname: "/accounts/new", params: FROM_HOME });

/**
 * Home: the check-in row, net worth, the section cards and, for people who work for
 * themselves, the "Log work" row. Restored without reaching Flump, Home shows the saved figures with
 * their age (S7), or says it is offline with Try again while the other tabs stay usable. A person who
 * chose Clear view has that page here instead.
 */
export default function HomeTab() {
  const shell = useShell();
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  const { profile, features, waiting } = usePhoneTabs();
  const clearView = clearViewState(profile.data, features, waiting);
  const showsLogWork = isPageShown(profile.data?.enabledPages, "invoicing", {
    selfEmployed: profileEmploymentType(profile.data) === "self-employed",
    features,
    country: profile.data?.country,
  });
  const openCard: OpenHomeCard = (key, to, taxYear) => {
    if (to === "addSalary") {
      openTab({ pathname: "/pay", params: { edit: "1" } });
    } else if (to === "addSelfEmployed" && taxYear) {
      openSelfAssessmentSource("self-employed", taxYearToParam(taxYear));
    } else if (to === "add" && key === "budget") {
      openBudgetWizard();
    } else if (to === "add") {
      openAddAccount(ADD_TYPE[key], "home");
    } else {
      openPage(key);
    }
  };
  const openExtraCard: OpenHomeExtraCard = (page, id) => {
    if (page === "account") {
      router.push({ pathname: "/accounts/[id]", params: { id, ...FROM_HOME } });
    } else if (page === "plan") {
      router.push({ pathname: "/plan-a-change/[id]", params: { id } });
    } else if (page === "groups") {
      router.push("/split-costs");
    } else if (page === "business") {
      router.push("/business");
    } else {
      openPage(EXTRA_CARD_PAGE[page]);
    }
  };
  if (useOpensTour(profile.data, shell.offline)) {
    return null;
  }
  // In front or not: a kept account change is said by the page in front only (`FocusedScreen`).
  return (
    <FocusedScreen>
      <OfflineReading>
        {clearView === "waiting" ? (
          <Loading />
        ) : clearView === "shown" ? (
          <ClearView
            onSignOut={shell.signOut}
            onOpenCheckIn={() => router.push("/check-in")}
            onOpenAccounts={() => router.navigate("/accounts")}
            onOpenBudget={() => router.navigate("/budget")}
            onAddAccount={addAccount}
            marketingOrigin={shell.marketingOrigin}
          />
        ) : (
          <Home
            onSignOut={shell.signOut}
            onOpenCheckIn={() => router.push("/check-in")}
            onOpenImports={() => router.push("/imports")}
            onOpenHistory={() => router.push({ pathname: "/accounts/history", params: FROM_HOME })}
            onOpenAccounts={() => router.navigate("/accounts")}
            onOpenConnectAi={() => router.push("/page/connectAi")}
            onOpenPlan={() => router.push("/settings/plan")}
            onOpenAiSetUp={
              aiServerAddress(shell.apiBaseUrl) ? () => router.push("/ai-set-up") : undefined
            }
            onAddAccount={addAccount}
            onAddEstimate={() =>
              router.push({ pathname: "/accounts/new", params: { estimate: "1", ...FROM_HOME } })
            }
            onAddBudget={openBudgetWizard}
            onOpenCard={openCard}
            onOpenExtraCard={openExtraCard}
            onOpenSetupStep={openSetupStep}
            onFinishSetup={() => router.push("/onboarding")}
            onLogWork={showsLogWork ? openLogWork : undefined}
            marketingOrigin={shell.marketingOrigin}
          />
        )}
      </OfflineReading>
    </FocusedScreen>
  );
}
