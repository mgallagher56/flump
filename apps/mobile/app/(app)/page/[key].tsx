import { isPhoneTabKey } from "@flump/api-contract";
import { Redirect, router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import type { Href } from "expo-router";
import { useCallback, useContext, useMemo } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { ESTIMATES } from "../../../src/copy/mortgageEstimates";
import { useFeaturesRead } from "../../../src/data/features";
import { findMorePage, MORTGAGE_ESTIMATES_KEY } from "../../../src/navigation/navItems";
import { useOpenTab } from "../../../src/navigation/openTab";
import { isPageInClosedArea, pageArea } from "../../../src/navigation/pageSwitches";
import { pageTitleFor } from "../../../src/navigation/pageTitles";
import { isAlwaysTabRoute, tabPathFor, usePhoneTabs } from "../../../src/navigation/phoneTabs";
import { QuickActionsHost } from "../../../src/navigation/quickActionsHost";
import {
  DebtSectionPage,
  InvoicingReading,
  MortgageSectionPage,
  openTool,
  PensionSectionPage,
  RetirementSectionPage,
  SavingsSectionPage,
  SelfAssessmentSectionPage,
  useOpenMortgageRateChange,
} from "../../../src/navigation/sectionPages";
import {
  AI_GUIDE_MARKETING_PATH,
  IMPORTS_WEB_ROUTE,
  useShell,
  webLink,
} from "../../../src/navigation/shell";
import { Calculators } from "../../../src/screens/Calculators/Calculators";
import { ComingSoon } from "../../../src/screens/ComingSoon/ComingSoon";
import { ConnectAi } from "../../../src/screens/ConnectAi/ConnectAi";
import { Invoicing } from "../../../src/screens/Invoicing/Invoicing";
import { Loading } from "../../../src/screens/Loading/Loading";
import { MortgageEstimates } from "../../../src/screens/MortgageEstimates/MortgageEstimates";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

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
 * A page from the More list, also opened by `flump://page/<key>` (E12 S4). Accounts, Budget and Pay
 * always open as their tab, and the other pages while they are on the bar, so the bar stays visible
 * with that tab selected; the rest open here stacked over the tabs with Back. Until the profile
 * says which tabs are on the bar, nothing is decided, but the page itself is drawn: off the bar it
 * is already the right page, and on the bar it fills the screen until the switch to its tab ends,
 * so the stacked screen is never a bare header.
 * A page in an area with a rollout flag waits (a titled progress indicator) for the first flags
 * read, so a closed area's page is never drawn; one in a closed area is Page not found.
 */
export default function MorePageRoute() {
  // `log`: Home's "Log work" opens Work log and invoicing at its add sheet, here or on its tab.
  const { key, log } = useLocalSearchParams<{ key: string; log?: string }>();
  const { activeKeys, waiting, features } = usePhoneTabs();
  const flags = useFeaturesRead({ enabled: !useShell().offline });
  const openTab = useOpenTab();
  // The quick actions plus sits above the bottom safe area here, as there is no tab bar.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  // On its tab, Work log and invoicing still gets the "Log work" request. Kept the same object
  // between renders, so the dismiss runs once.
  const dismissHref = useMemo<Href | undefined>(
    () => (key === "invoicing" && log ? { pathname: "/invoicing", params: { log } } : undefined),
    [key, log],
  );

  if (key === "settings") {
    return <Redirect href="/settings" />;
  }
  // A page in an area not open yet (rollout flags) is a page the app does not know, as on web.
  // Until the first flags read answers, such a page waits rather than drawing (and reading) first.
  if (flags.waiting && pageArea(key ?? "") !== undefined) {
    return (
      <>
        <Stack.Screen options={{ title: pageTitleFor(key ?? "") ?? "" }} />
        <Loading />
      </>
    );
  }
  if (isPageInClosedArea(key ?? "", { features })) {
    return <PageNotFound way="more" onGo={() => openTab("/more")} />;
  }
  // Accounts, Budget and Pay are tabs whatever the profile says; the other bar pages wait for it.
  const undecided = waiting && isPhoneTabKey(key) && !isAlwaysTabRoute(key);
  const tabPath = undecided ? undefined : tabPathFor(key ?? "", activeKeys);
  // One shape either way, so the page drawn while undecided stays mounted through the switch.
  return (
    <>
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
    </>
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
      ) : page?.key === "tools" ? (
        <Calculators onOpenTool={openTool} />
      ) : page?.key === "connectAi" ? (
        // Never wrapped in OfflineReading: connection tokens are never cached offline (plan 9.11).
        <ConnectAi
          offline={shell.offline}
          onRetry={shell.retry}
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          guideUrl={`${shell.marketingOrigin.replace(/\/+$/, "")}${AI_GUIDE_MARKETING_PATH}`}
          serverUrl={shell.apiBaseUrl ? `${shell.apiBaseUrl.replace(/\/+$/, "")}/mcp` : undefined}
          importsLink={webLink(shell, IMPORTS_WEB_ROUTE)}
        />
      ) : page ? (
        <ComingSoon pageKey={page.key} label={page.label} webRoute={page.webRoute} />
      ) : (
        <PageNotFound way="more" onGo={() => openTab("/more")} />
      )}
    </>
  );
}
