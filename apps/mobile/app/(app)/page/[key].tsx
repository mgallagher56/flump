import { isPhoneTabKey } from "@flump/api-contract";
import { Redirect, router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import type { Href } from "expo-router";
import { useCallback } from "react";
import { ESTIMATES } from "../../../src/copy/mortgageEstimates";
import { findMorePage } from "../../../src/navigation/navItems";
import { useOpenTab } from "../../../src/navigation/openTab";
import { pageTitleFor } from "../../../src/navigation/pageTitles";
import { isAlwaysTabRoute, tabPathFor, usePhoneTabs } from "../../../src/navigation/phoneTabs";
import {
  DebtSectionPage,
  MORTGAGE_ESTIMATES_KEY,
  MortgageSectionPage,
  openTool,
  PensionSectionPage,
  RetirementSectionPage,
  SavingsSectionPage,
  SelfAssessmentSectionPage,
} from "../../../src/navigation/sectionPages";
import {
  AI_GUIDE_MARKETING_PATH,
  IMPORTS_WEB_ROUTE,
  INVOICING_WEB_ROUTE,
  useShell,
  webLink,
} from "../../../src/navigation/shell";
import { Calculators } from "../../../src/screens/Calculators/Calculators";
import { ComingSoon } from "../../../src/screens/ComingSoon/ComingSoon";
import { ConnectAi } from "../../../src/screens/ConnectAi/ConnectAi";
import { Invoicing } from "../../../src/screens/Invoicing/Invoicing";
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
 * says which tabs are on the bar, nothing is decided and nothing is drawn.
 */
export default function MorePageRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const shell = useShell();
  const { activeKeys, waiting } = usePhoneTabs();
  const openTab = useOpenTab();

  if (key === "settings") {
    return <Redirect href="/settings" />;
  }
  // Accounts, Budget and Pay are tabs whatever the profile says; the other bar pages wait for it.
  if (waiting && isPhoneTabKey(key) && !isAlwaysTabRoute(key)) {
    return null;
  }
  const tabPath = tabPathFor(key ?? "", activeKeys);
  if (tabPath) {
    return <DismissToTab href={tabPath} />;
  }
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
          />
        </OfflineReading>
      </>
    );
  }
  const page = findMorePage(key ?? "");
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
        // Work log and invoicing (E12 S23); client details stay off the phone (ruling 6).
        <Invoicing
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          websiteLink={webLink(shell, INVOICING_WEB_ROUTE)}
          onOpenSelfAssessment={() =>
            router.push({ pathname: "/page/[key]", params: { key: "tax" } })
          }
        />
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
