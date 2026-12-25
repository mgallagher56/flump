import { router, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import type { ReactNode } from "react";
import { useWorkLogReading } from "../data/invoicing";
import { useOutboxContext } from "../data/OutboxProvider";
import { usePlanReading } from "../data/retirementPlan";
import { useSavedPlansReading } from "../data/savedPlans";
import { useSplitCostsReading } from "../data/splitCosts";
import { openSelfAssessmentSource } from "../features/tax/openSelfAssessmentSource";
import { Debt } from "../screens/Debt/Debt";
import { Mortgage } from "../screens/Mortgage/Mortgage";
import { OfflineReading } from "../screens/OfflineReading/OfflineReading";
import { Pension } from "../screens/Pension/Pension";
import { Retirement } from "../screens/Retirement/Retirement";
import { Savings } from "../screens/Savings/Savings";
import { SelfAssessment } from "../screens/SelfAssessment/SelfAssessment";
import { MORTGAGE_ESTIMATES_KEY } from "./navItems";
import { useOpenPage } from "./openPage";
import { useOpenTab } from "./openTab";
import { tabPathFor, usePhoneTabs } from "./phoneTabs";
import { openBirthYear } from "./profileRoute";
import { ADD_ACCOUNT_TYPE, openAddAccount } from "./quickActions";
import { FocusedScreen } from "./screenFocus";
import { MORTGAGE_WEB_ROUTE, useShell, webLink } from "./shell";
import { OPENER_PARAM } from "./sidebarNav";
import type { SharedPageOpener } from "./sidebarNav";

/** One calculator in the app (E12 S14). */
export const openTool = (slug: string) =>
  router.push({ pathname: "/calculators/[slug]", params: { slug } });

/** Web's "Overpay or save" on the Mortgage screen: the app's own calculator (S14). */
const openOverpayOrSave = () => openTool("mortgage-overpayment-vs-isa-calculator");

/**
 * The shared account pages a section opens, each told which page opened it (`opener`), so the
 * sidebar keeps that page current: S8's edit form (delete sits inside it), an account's own page
 * (a goal's account from Savings, an overdrawn current account on Debt) and the add form.
 */
function accountLinks(opener: SharedPageOpener) {
  return {
    editAccount: (id: string) =>
      router.push({ pathname: "/accounts/[id]/edit", params: { id, [OPENER_PARAM]: opener } }),
    openAccount: (id: string) =>
      router.push({ pathname: "/accounts/[id]", params: { id, [OPENER_PARAM]: opener } }),
    addAccount: (type: string, subtype?: "home" | "rental") =>
      openAddAccount(type, opener, subtype),
    openPayoffMonth: (id: string) =>
      router.push({
        pathname: "/accounts/[id]",
        params: { id, payoff: "1", [OPENER_PARAM]: opener },
      }),
  };
}

const DEBT_LINKS = accountLinks("debt");
const MORTGAGE_LINKS = accountLinks("mortgage");
const SAVINGS_LINKS = accountLinks("savings");
const PENSION_LINKS = accountLinks("pension");

/** Mortgage's and Savings' links to Mortgage estimates, on top of the page so Back returns here. */
const openMortgageEstimates = () =>
  router.push({ pathname: "/page/[key]", params: { key: MORTGAGE_ESTIMATES_KEY } });

export const GOALS_IN_ORDER_SHOWN = "goals-in-order";

const openGoalsInOrder = () =>
  router.push({
    pathname: "/page/[key]",
    params: { key: "yearPlan", show: GOALS_IN_ORDER_SHOWN },
  });

/** Shared Debt screen wrapper used by both `/(tabs)/debt` and `/page/debt`. */
export function DebtSectionPage() {
  const shell = useShell();
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  return (
    <FocusedScreen>
      <OfflineReading>
        <Debt
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          onOpenCalculators={() => openPage("tools")}
          onAddDebt={() => DEBT_LINKS.addAccount(ADD_ACCOUNT_TYPE.debt)}
          onEditDebt={DEBT_LINKS.editAccount}
          onOpenAccount={DEBT_LINKS.openAccount}
          onOpenPayoffMonth={DEBT_LINKS.openPayoffMonth}
          onOpenBudget={() => openTab("/budget")}
          onOpenGoalsInOrder={openGoalsInOrder}
        />
      </OfflineReading>
    </FocusedScreen>
  );
}

/** Mortgage's `tool` value that opens its what-if on the rate change tool (web's `?tool=`). */
const RATE_CHANGE_TOOL = "rate-change";

/**
 * Mortgage estimates' "See what a rate change would do to your mortgage" (web's
 * `/app/mortgage?tool=rate-change`): Mortgage's tab while it is on the bar, else `/page/mortgage`
 * on top, so Back returns to the estimates.
 */
export function useOpenMortgageRateChange(): () => void {
  const { activeKeys } = usePhoneTabs();
  const openTab = useOpenTab();
  return useCallback(() => {
    const params = { tool: RATE_CHANGE_TOOL };
    if (tabPathFor("mortgage", activeKeys)) {
      openTab({ pathname: "/mortgage", params });
    } else {
      router.push({ pathname: "/page/[key]", params: { key: "mortgage", ...params } });
    }
  }, [activeKeys, openTab]);
}

/**
 * Shared Mortgage screen wrapper used by both `/(tabs)/mortgage` and `/page/mortgage`.
 * `?tool=rate-change`, from Mortgage estimates' rate change link, opens that tool once.
 */
export function MortgageSectionPage() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { tool } = useLocalSearchParams<{ tool?: string }>();
  const forgetTool = useCallback(() => router.setParams({ tool: undefined }), []);
  return (
    <FocusedScreen>
      <OfflineReading>
        <Mortgage
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          links={{
            btlProperties: webLink(shell, MORTGAGE_WEB_ROUTE),
          }}
          onOpenOverpayOrSave={openOverpayOrSave}
          onOpenEstimates={openMortgageEstimates}
          onAddMortgage={(kind) => MORTGAGE_LINKS.addAccount(ADD_ACCOUNT_TYPE.mortgage, kind)}
          onOpenAccounts={() => openTab("/accounts")}
          openRateChange={tool === RATE_CHANGE_TOOL}
          onRateChangeOpened={forgetTool}
        />
      </OfflineReading>
    </FocusedScreen>
  );
}

/** Shared Savings screen wrapper used by both `/(tabs)/savings` and `/page/savings`. */
export function SavingsSectionPage() {
  const shell = useShell();
  const openTab = useOpenTab();
  return (
    <FocusedScreen>
      <OfflineReading>
        <Savings
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          onOpenEstimates={openMortgageEstimates}
          onAddAccount={() => SAVINGS_LINKS.addAccount(ADD_ACCOUNT_TYPE.savings)}
          onEditAccount={SAVINGS_LINKS.editAccount}
          onOpenAccount={SAVINGS_LINKS.openAccount}
          onOpenGoalsInOrder={openGoalsInOrder}
          onOpenBreathingRoom={() =>
            openTab({ pathname: "/budget", params: { show: "breathing-room" } })
          }
        />
      </OfflineReading>
    </FocusedScreen>
  );
}

/** Shared Pension screen wrapper used by both `/(tabs)/pension` and `/page/pension`. */
export function PensionSectionPage() {
  const shell = useShell();
  const openPage = useOpenPage();
  const openTab = useOpenTab();
  return (
    <FocusedScreen>
      <OfflineReading>
        <Pension
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          onOpenPayDetails={() => openTab({ pathname: "/pay", params: { edit: "1" } })}
          onAddPot={() => PENSION_LINKS.addAccount(ADD_ACCOUNT_TYPE.pensionPot)}
          onEditPot={PENSION_LINKS.editAccount}
          onOpenRetirement={() => openPage("retirement")}
          onOpenSelfAssessment={() => openPage("tax")}
        />
      </OfflineReading>
    </FocusedScreen>
  );
}

/**
 * Shared Retirement screen wrapper used by both `/(tabs)/retirement` and `/page/retirement`.
 * Its plan is an optional sealed read (ruling 1): restored offline with the other figures but no
 * plan, this page alone shows `Offline`, with no saved-figures notice above it.
 */
export function RetirementSectionPage() {
  const shell = useShell();
  const openPage = useOpenPage();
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
        onAddBirthYear={openBirthYear}
        onOpenPension={() => openPage("pension")}
      />
    </OfflineReading>
  );
}

/** Shared Self Assessment screen wrapper used by both `/(tabs)/tax` and `/page/tax`. */
export function SelfAssessmentSectionPage() {
  const shell = useShell();
  const openTab = useOpenTab();
  return (
    <SelfAssessment
      onSignOut={shell.signOut}
      marketingOrigin={shell.marketingOrigin}
      onOpenSource={openSelfAssessmentSource}
      onOpenPay={() => openTab("/pay")}
      onOpenAccounts={() => openTab("/accounts")}
    />
  );
}

/**
 * Around the Work log and invoicing page, on both its routes. On a phone that keeps changes made
 * offline (11 December 2026) the work log list is a sealed optional read, as the retirement plan
 * is: offline with it, the page shows it under the saved figures notice, with Log work and Edit
 * kept here to send later; without it, this page alone shows `Offline`. Online, the changes that
 * need the person show above it. With no such phone the page decides offline on its own, as before.
 */
export function InvoicingReading({ children }: { children: ReactNode }) {
  const keepsEdits = useOutboxContext() !== null;
  const workLogs = useWorkLogReading();
  return keepsEdits ? (
    <OfflineReading
      readable={workLogs.readable}
      ownSavedAt={workLogs.ownSavedAt}
      onOwnTooOld={workLogs.onOwnTooOld}
    >
      {children}
    </OfflineReading>
  ) : (
    children
  );
}

/**
 * Around the Split costs pages (`id` is the open group's, or null for the list), as
 * `InvoicingReading`: offline each shows its own sealed read, or `Offline` without it, and a cost
 * that needs the person shows above it.
 */
export function SplitCostsReading({ id, children }: { id: string | null; children: ReactNode }) {
  const keepsEdits = useOutboxContext() !== null;
  const reading = useSplitCostsReading(id);
  return keepsEdits ? <OfflineReading {...reading}>{children}</OfflineReading> : children;
}

export function SavedPlansReading({ children }: { children: ReactNode }) {
  return <OfflineReading {...useSavedPlansReading()}>{children}</OfflineReading>;
}
