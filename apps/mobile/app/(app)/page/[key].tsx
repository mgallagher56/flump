import { isPhoneTabKey } from "@flump/api-contract";
import { Redirect, router, Stack, useLocalSearchParams } from "expo-router";
import { CALCULATORS } from "../../../src/copy/calculators";
import { MORTGAGE } from "../../../src/copy/mortgage";
import { ESTIMATES } from "../../../src/copy/mortgageEstimates";
import { PENSION } from "../../../src/copy/pension";
import { RETIREMENT_PAGE } from "../../../src/copy/retirement";
import { SAVINGS } from "../../../src/copy/savings";
import { findMorePage } from "../../../src/navigation/navItems";
import { TAB_PATH_FOR_KEY, usePhoneTabs } from "../../../src/navigation/phoneTabs";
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
  useShell,
  webLink,
} from "../../../src/navigation/shell";
import { Calculators } from "../../../src/screens/Calculators/Calculators";
import { ComingSoon } from "../../../src/screens/ComingSoon/ComingSoon";
import { ConnectAi } from "../../../src/screens/ConnectAi/ConnectAi";
import { MortgageEstimates } from "../../../src/screens/MortgageEstimates/MortgageEstimates";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";
import { PageNotFound } from "../../../src/screens/PageNotFound/PageNotFound";

/**
 * A page from the More list, also opened by `flump://page/<key>` (E12 S4). Pages currently in
 * the active tab bar redirect to their tab route so the bar stays visible with that tab selected;
 * pages not currently on the bar open here stacked over the tabs with Back.
 */
export default function MorePageRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const shell = useShell();
  const { activeKeys } = usePhoneTabs();

  if (key === "settings") {
    return <Redirect href="/settings" />;
  }
  if (key === "accounts") {
    return <Redirect href="/accounts" />;
  }
  if (key === "budget") {
    return <Redirect href="/budget" />;
  }
  if (key === "takeHome") {
    return <Redirect href="/pay" />;
  }
  if (isPhoneTabKey(key) && activeKeys.has(key)) {
    return <Redirect href={TAB_PATH_FOR_KEY[key]} />;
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
            onOpenPay={() => router.navigate("/pay")}
            onOpenBudget={() => router.navigate("/budget")}
          />
        </OfflineReading>
      </>
    );
  }
  const page = findMorePage(key ?? "");
  return (
    <>
      {/* Page titles are web's own ("Your mortgage", "Your savings", "Your retirement"). */}
      <Stack.Screen
        options={{
          title:
            page?.key === "mortgage"
              ? MORTGAGE.title
              : page?.key === "savings"
                ? SAVINGS.title
                : page?.key === "pension"
                  ? PENSION.title
                  : page?.key === "tools"
                    ? CALCULATORS.title
                    : page?.key === "retirement"
                      ? RETIREMENT_PAGE.heading
                      : (page?.label ?? ""),
        }}
      />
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
        <PageNotFound way="more" onGo={() => router.navigate("/more")} />
      )}
    </>
  );
}
