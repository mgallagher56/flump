import { isPhoneTabKey } from "@flump/api-contract";
import { ESTIMATES } from "@flump/copy/mortgageEstimates";
import { Redirect, router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import type { Href } from "expo-router";
import { useCallback, useContext, useMemo } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { AreaGate } from "../../../src/navigation/areaGate";
import { learnGuidePath } from "../../../src/navigation/learnItems";
import { findMorePage, MORTGAGE_ESTIMATES_KEY } from "../../../src/navigation/navItems";
import { useOpenTab } from "../../../src/navigation/openTab";
import { pageTitleFor } from "../../../src/navigation/pageTitles";
import { isAlwaysTabRoute, tabPathFor, usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { QuickActionsHost } from "../../../src/navigation/quickActionsHost";
import {
  DebtSectionPage,
  GOALS_IN_ORDER_SHOWN,
  InvoicingReading,
  MortgageSectionPage,
  openTool,
  PensionSectionPage,
  RetirementSectionPage,
  SavingsSectionPage,
  SelfAssessmentSectionPage,
  useOpenMortgageRateChange,
} from "../../../src/navigation/sectionPages";
import { aiServerAddress } from "../../../src/navigation/serverAddress";
import { WhatYouUsePage } from "../../../src/navigation/settingsPages";
import { AI_GUIDE_MARKETING_PATH, useShell } from "../../../src/navigation/shell";
import { sitePage } from "../../../src/navigation/sitePage";
import { Calculators } from "../../../src/screens/Calculators/Calculators";
import { ComingSoon } from "../../../src/screens/ComingSoon/ComingSoon";
import { ConnectAi } from "../../../src/screens/ConnectAi/ConnectAi";
import { Invoicing } from "../../../src/screens/Invoicing/Invoicing";
import { Learn } from "../../../src/screens/Learn/Learn";
import { Loading } from "../../../src/screens/Loading/Loading";
import { MoneyHelp } from "../../../src/screens/MoneyHelp/MoneyHelp";
import { MortgageEstimates } from "../../../src/screens/MortgageEstimates/MortgageEstimates";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";
import { YearPlan } from "../../../src/screens/YearPlan/YearPlan";

/**
 * Goes back to the one set of tabs beneath and selects `href`'s tab. `<Redirect>` replaces, which
 * on the signed-in stack leaves a second copy of the tabs on top of the first (Back would land on
 * it, every tab mounted twice); `dismissTo` pops to the tabs already there.
 */
function DismissToTab({ href }: { href: Href }) {
  useFocusEffect(
    useCallback(() => {
      router.dismissTo(href);
    }, [href]),
  );
  return null;
}

/**
 * A page from More, also opened by `flump://page/<key>` (E12 S4). Accounts, Budget and Pay
 * always open as their tab, and the other pages while they are on the bar, so the bar stays visible
 * with that tab selected; the rest open here stacked over the tabs with Back. Until the profile
 * says which tabs are on the bar, nothing is decided, but the page itself is drawn: off the bar it
 * is already the right page, and on the bar it fills the screen until the switch to its tab ends,
 * so the stacked screen is never a bare header.
 * A page in an area with a rollout flag goes through `AreaGate`: it waits for the first flags read
 * and, in a closed area, says it is coming soon instead.
 */
export default function MorePageRoute() {
  // `log`: Home's "Log work" opens Work log and invoicing at its add sheet, here or on its tab.
  // `add`: a widget's "Add expense" opens Budget at its add sheet, on its tab.
  const { key, log, add } = useLocalSearchParams<{ key: string; log?: string; add?: string }>();
  const { activeKeys, waiting } = usePhoneTabs();
  // The quick actions plus sits above the bottom safe area here, as there is no tab bar.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  // On its tab, the page still gets its request. Kept the same object between renders, so the
  // dismiss runs once.
  const dismissHref = useMemo<Href | undefined>(() => {
    if (key === "invoicing" && log) {
      return { pathname: "/invoicing", params: { log } };
    }
    return key === "budget" && add ? { pathname: "/budget", params: { add } } : undefined;
  }, [key, log, add]);

  if (key === "settings") {
    return <Redirect href="/settings" />;
  }
  // Accounts, Budget and Pay are tabs whatever the profile says; the other bar pages wait for it.
  const undecided = waiting && isPhoneTabKey(key) && !isAlwaysTabRoute(key);
  const tabPath = undecided ? undefined : tabPathFor(key ?? "", activeKeys);
  // One shape either way, so the page drawn while undecided stays mounted through the switch.
  return (
    <AreaGate pageKey={key ?? ""} stacked>
      {tabPath ? <DismissToTab href={dismissHref ?? tabPath} /> : null}
      {/* Accounts, Budget and Pay have no page of their own here, so a named progress indicator. */}
      {tabPath && isAlwaysTabRoute(key ?? "") ? (
        <>
          <Stack.Screen options={{ title: pageTitleFor(key ?? "") ?? "" }} />
          <Loading />
        </>
      ) : (
        // On the bar, the tab gets the request; this page only closes.
        <QuickActionsHost under={bottomInset} pageReachesBottom>
          <MorePageBody pageKey={key ?? ""} logRequest={tabPath ? undefined : log} />
        </QuickActionsHost>
      )}
    </AreaGate>
  );
}

/** The page for `pageKey` as it shows stacked over the tabs, with its header title. */
function MorePageBody({
  pageKey: key,
  logRequest,
}: {
  pageKey: string;
  /** Opens Work log and invoicing at its add sheet. */
  logRequest: string | undefined;
}) {
  const shell = useShell();
  const openTab = useOpenTab();
  const openRateChange = useOpenMortgageRateChange();
  const { show } = useLocalSearchParams<{ show?: string }>();

  if (key === MORTGAGE_ESTIMATES_KEY) {
    return (
      <>
        <Stack.Screen options={{ title: ESTIMATES.title }} />
        {/* All four reads are sealed (S7), so offline it shows the saved figures and the tools work. */}
        <OfflineReading>
          <MortgageEstimates
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            onOpenPay={() => openTab("/pay")}
            onOpenBudget={() => openTab("/budget")}
            onOpenRateChange={openRateChange}
          />
        </OfflineReading>
      </>
    );
  }
  // The phone's own Imports row (`MORE_APP_ONLY_FOOTER`) opens the list on its own route.
  if (key === "imports") {
    return <Redirect href="/imports" />;
  }
  if (key === "splitCosts") {
    return <Redirect href="/split-costs" />;
  }
  if (key === "plans") {
    return <Redirect href="/plan-a-change" />;
  }
  if (key === "business") {
    return <Redirect href="/business" />;
  }
  const page = findMorePage(key);
  return (
    <>
      {/* Page titles are web's own ("Your mortgage", "Your savings", "Your retirement"). */}
      <Stack.Screen options={{ title: pageTitleFor(page?.key ?? "") ?? "" }} />
      {page?.key === "debt" ? (
        <DebtSectionPage />
      ) : page?.key === "mortgage" ? (
        <MortgageSectionPage />
      ) : page?.key === "savings" ? (
        <SavingsSectionPage />
      ) : page?.key === "pension" ? (
        <PensionSectionPage />
      ) : page?.key === "retirement" ? (
        <RetirementSectionPage />
      ) : page?.key === "tax" ? (
        <SelfAssessmentSectionPage />
      ) : page?.key === "invoicing" ? (
        // Work log and invoicing (E12 S23); invoice and client details stay off the phone (ruling
        // 6), the work log list alone is sealed for offline (owner, 11 December 2026).
        <InvoicingReading>
          <Invoicing
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            logRequest={logRequest}
            onOpenSelfAssessment={() =>
              router.push({ pathname: "/page/[key]", params: { key: "tax" } })
            }
          />
        </InvoicingReading>
      ) : page?.key === "yearPlan" ? (
        <OfflineReading>
          <YearPlan
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            offline={shell.offline}
            onOpenBudget={() => openTab("/budget")}
            onOpenTry={(option) =>
              router.push({
                pathname: "/plan-a-change/[id]",
                params: { id: "new", try: option },
              })
            }
            onOpenNextYear={() =>
              router.push({
                pathname: "/plan-a-change/[id]",
                params: { id: "new", start: "next-year" },
              })
            }
            onOpenSavings={() => openTab("/savings")}
            onOpenDebt={() => openTab("/debt")}
            onOpenPlus={() => router.push("/settings/plan")}
            showGoals={show === GOALS_IN_ORDER_SHOWN}
          />
        </OfflineReading>
      ) : page?.key === "tools" ? (
        <Calculators onOpenTool={openTool} />
      ) : page?.key === "learn" ? (
        // Money guides: public reading, open to everyone, so no rollout flag (as web's /learn).
        <Learn onOpenGuide={(slug) => router.push(learnGuidePath(slug))} />
      ) : page?.key === "moneyHelp" ? (
        // Public reading like the guides: one fixed list, so no rollout flag and nothing read.
        <MoneyHelp />
      ) : page?.key === "whatYouUse" ? (
        <WhatYouUsePage />
      ) : page?.key === "connectAi" ? (
        // Never wrapped in OfflineReading: connection tokens are never cached offline (plan 9.11).
        <ConnectAi
          offline={shell.offline}
          onRetry={shell.retry}
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          guideUrl={sitePage(shell.marketingOrigin, AI_GUIDE_MARKETING_PATH)}
          serverUrl={aiServerAddress(shell.apiBaseUrl)}
          onOpenImports={() => router.push("/imports")}
        />
      ) : page ? (
        <ComingSoon pageKey={page.key} label={page.label} webRoute={page.webRoute} />
      ) : (
        <PageNotFound way="more" onGo={() => openTab("/more")} />
      )}
    </>
  );
}
