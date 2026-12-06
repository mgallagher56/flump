import { Redirect, router, Stack, useLocalSearchParams } from "expo-router";
import { CALCULATORS } from "../../../src/copy/calculators";
import { MORTGAGE } from "../../../src/copy/mortgage";
import { ESTIMATES } from "../../../src/copy/mortgageEstimates";
import { PENSION } from "../../../src/copy/pension";
import { RETIREMENT_PAGE } from "../../../src/copy/retirement";
import { SAVINGS } from "../../../src/copy/savings";
import { usePlanReading } from "../../../src/data/retirementPlan";
import {
  openSelfAssessmentSource,
  selfAssessmentLinks,
} from "../../../src/features/tax/selfAssessmentLinks";
import { findMorePage } from "../../../src/navigation/navItems";
import {
  AI_GUIDE_MARKETING_PATH,
  DEBTS_WEB_ROUTE,
  IMPORTS_WEB_ROUTE,
  MORTGAGE_WEB_ROUTE,
  PROFILE_SETTINGS_WEB_ROUTE,
  SALARY_WEB_ROUTE,
  SET_UP_WEB_ROUTE,
  useShell,
  webLink,
} from "../../../src/navigation/shell";
import { Calculators } from "../../../src/screens/Calculators";
import { ComingSoon } from "../../../src/screens/ComingSoon";
import { ConnectAi } from "../../../src/screens/ConnectAi";
import { Debt } from "../../../src/screens/Debt";
import { Mortgage } from "../../../src/screens/Mortgage";
import { MortgageEstimates } from "../../../src/screens/MortgageEstimates";
import { OfflineReading } from "../../../src/screens/OfflineReading";
import { PageNotFound } from "../../../src/screens/PageNotFound";
import { Pension } from "../../../src/screens/Pension";
import { Retirement } from "../../../src/screens/Retirement";
import { Savings } from "../../../src/screens/Savings";
import { SelfAssessment } from "../../../src/screens/SelfAssessment";

/**
 * Web's "Compare paying off early with saving": the same calculator on the website until the Debt
 * screen's test is updated for the in-app link (S14 PR B left it, see the parity log).
 */
const OVERPAY_OR_SAVE_WEB_ROUTE = "/tools/mortgage-overpayment-vs-isa-calculator";
/** One calculator in the app (E12 S14). */
const openTool = (slug: string) =>
  router.push({ pathname: "/calculators/[slug]", params: { slug } });
/** Web's "Overpay or save" on the Mortgage screen: the app's own calculator (S14). */
const openOverpayOrSave = () => openTool("mortgage-overpayment-vs-isa-calculator");

/** S8's add form, opened on a starting type. */
const addAccount = (type: string) => router.push({ pathname: "/accounts/new", params: { type } });
/** S8's edit form; delete sits inside it. */
const editAccount = (id: string) =>
  router.push({ pathname: "/accounts/[id]/edit", params: { id } });
/**
 * Web's "Mortgage estimates" (E12 S22, ruling 7): the app's own at `flump://page/mortgage-estimates`.
 * Web's drawer has no item for it, so it has no More row. Mortgage's "Mortgage estimates" and
 * Savings' "See mortgage estimates" open it in the app.
 */
const MORTGAGE_ESTIMATES_KEY = "mortgage-estimates";
/** Mortgage's and Savings' links to Mortgage estimates, on top of the page so Back returns here. */
const openMortgageEstimates = () =>
  router.push({ pathname: "/page/[key]", params: { key: MORTGAGE_ESTIMATES_KEY } });
/** Another page of the More list, on top of this one so Back returns here. */
const openPage = (key: "pension" | "retirement") =>
  router.push({ pathname: "/page/[key]", params: { key } });

/**
 * A page from the More list, also opened by `flump://page/<key>` (E12 S4). Cards and loans and
 * Mortgage are the app's own (E12 S11), and Savings and Pension (E12 S12); the rest link to the same
 * page on the website until their slice. Retirement is the app's own since S21, and Mortgage
 * estimates since S22 (no More row: web's drawer has none). Settings is the
 * app's own list (E12 S9), and Calculators (E12 S14), which reads nothing, so it is not wrapped in
 * `OfflineReading`. An unknown key gets one way back, to More. Restored without reaching Flump,
 * these show the saved figures with their age (S7).
 */
export default function MorePageRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const shell = useShell();
  if (key === "settings") {
    return <Redirect href="/settings" />;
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
            links={{ setUp: webLink(shell, SET_UP_WEB_ROUTE) }}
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
      {/* Page titles are web's own ("Your mortgage", "Your savings", "Retirement plan"). */}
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
                      ? RETIREMENT_PAGE.title
                      : (page?.label ?? ""),
        }}
      />
      {page?.key === "debt" ? (
        <OfflineReading>
          <Debt
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            links={{
              setUp: webLink(shell, SET_UP_WEB_ROUTE),
              compare: webLink(shell, OVERPAY_OR_SAVE_WEB_ROUTE),
              calculators: webLink(shell, DEBTS_WEB_ROUTE),
            }}
            onAddDebt={() => addAccount("Credit Card")}
            onEditDebt={editAccount}
            onOpenBudget={() => router.navigate("/budget")}
          />
        </OfflineReading>
      ) : page?.key === "mortgage" ? (
        <OfflineReading>
          <Mortgage
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            links={{
              setUp: webLink(shell, SET_UP_WEB_ROUTE),
              btlProperties: webLink(shell, MORTGAGE_WEB_ROUTE),
            }}
            onOpenOverpayOrSave={openOverpayOrSave}
            onOpenEstimates={openMortgageEstimates}
            onAddMortgage={() => addAccount("Mortgage")}
            onEditMortgage={editAccount}
            onOpenAccounts={() => router.navigate("/accounts")}
          />
        </OfflineReading>
      ) : page?.key === "savings" ? (
        <OfflineReading>
          <Savings
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            links={{
              setUp: webLink(shell, SET_UP_WEB_ROUTE),
            }}
            onOpenEstimates={openMortgageEstimates}
            onAddAccount={() => addAccount("Saving")}
            onEditAccount={editAccount}
          />
        </OfflineReading>
      ) : page?.key === "pension" ? (
        <OfflineReading>
          <Pension
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            links={{
              setUp: webLink(shell, SET_UP_WEB_ROUTE),
              profile: webLink(shell, SALARY_WEB_ROUTE),
              region: webLink(shell, PROFILE_SETTINGS_WEB_ROUTE),
            }}
            onAddPot={() => addAccount("Pension")}
            onEditPot={editAccount}
            onOpenRetirement={() => openPage("retirement")}
          />
        </OfflineReading>
      ) : page?.key === "retirement" ? (
        <RetirementPage />
      ) : page?.key === "tax" ? (
        // Self Assessment is the app's own (E12 S13); offline it shows Offline (decision 5).
        <SelfAssessment
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          links={selfAssessmentLinks(shell)}
          onOpenSource={openSelfAssessmentSource}
          onOpenPay={() => router.navigate("/pay")}
          onOpenAccounts={() => router.navigate("/accounts")}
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
        <PageNotFound way="more" onGo={() => router.navigate("/more")} />
      )}
    </>
  );
}

/**
 * Retirement (S21). Its plan is an optional sealed read (ruling 1): restored offline with the other
 * figures but no plan, this page alone shows `Offline`, with no saved-figures notice above it. The
 * page judges its plan's own age: the notice gives the older of the plan and the other figures, and
 * past 7 days the plan goes and this page alone shows `Offline`.
 */
function RetirementPage() {
  const shell = useShell();
  const plan = usePlanReading();
  return (
    <OfflineReading
      readable={plan.readable}
      ownSavedAt={plan.ownSavedAt}
      onOwnTooOld={plan.onOwnTooOld}
    >
      <Retirement
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        links={{
          setUp: webLink(shell, SET_UP_WEB_ROUTE),
          profile: webLink(shell, SALARY_WEB_ROUTE),
        }}
        onOpenPension={() => openPage("pension")}
      />
    </OfflineReading>
  );
}
