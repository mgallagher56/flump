import { PENSION, RETIREMENT, TRAP } from "@flump/copy/pension";
import {
  ownMonthlyPaymentFor,
  ownTaxTrapContributionSentence,
  pensionDetailsSaveBody,
  selectPensionPage,
  taxTrapContributionSentence,
  trapContributionPercent,
} from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import { Button, EmptyState, Icon, InfoTip, PageBody, PageHeader } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useLoaderData, useLocation } from "react-router";
import { AccountLineChart } from "~/components/charts/AccountLineChart/AccountLineChart";
import type { Account } from "~/containers/accounts/types";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { AddPensionAccountDialog } from "~/features/pension/components/AddPensionAccountDialog/AddPensionAccountDialog";
import { OwnContributionScenario } from "~/features/pension/components/OwnContributionScenario/OwnContributionScenario";
import { OwnPensionDetails } from "~/features/pension/components/OwnPensionDetails/OwnPensionDetails";
import { PensionAccountsList } from "~/features/pension/components/PensionAccountsList/PensionAccountsList";
import {
  PENSION_SCENARIO_ZONE_ID,
  PensionContributionScenario,
} from "~/features/pension/components/PensionContributionScenario/PensionContributionScenario";
import { PensionDetails } from "~/features/pension/components/PensionDetails/PensionDetails";
import type { PensionDetailsSaveValues } from "~/features/pension/components/PensionDetails/PensionDetails";
import { PensionRules } from "~/features/pension/components/PensionRules/PensionRules";
import { PensionSummary } from "~/features/pension/components/PensionSummary/PensionSummary";
import { useAddParam } from "~/hooks/useAddParam";
import { useSaidNotSaved } from "~/hooks/useExample";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useScenarioState } from "~/hooks/useScenarioState";
import { normalizeProfile, useUserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.pension";
import {
  REGION_ASSUMPTION_LABEL,
  REGION_SETTINGS_PATH,
  regionLinkStyle,
} from "~/utils/taxTrapCopy";
import { retirementLine, retirementLink, trapLine, trapText } from "./PensionContainer.styles";

const RETIREMENT_PATH = "/app/retirement";

/**
 * The pension page (E16 PR 7, decision RD6): saved facts first (hero "Total in your pots", what
 * goes in each month, "Your pots" with the salary and contributions and the quiet "UK pension rules" drawer), then
 * one ScenarioZone for the effect of a contribution change on take-home pay. Pension projections
 * live on the Retirement page. Headline figures read saved loader data only (ruling D2).
 */
const PensionContainer: FC = () => {
  const loaderData = useLoaderData<typeof loader>();
  const accounts: Array<Account> = loaderData?.accounts || [];
  const accountDetails: Array<any> = loaderData?.accountDetails || [];
  const userProfile = loaderData?.userProfile;

  const { formatCurrency } = useFormatCurrency();
  const { profile: rootProfile, updateProfile } = useUserProfile();
  // Loader data only (audit slice 8): this page's saved profile, else the root loader's.
  const profile = useMemo(
    () => (userProfile ? normalizeProfile(userProfile) : rootProfile),
    [userProfile, rootProfile],
  );

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const saidNotSaved = useSaidNotSaved();
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  // Bumped by "Model this contribution" so the page scrolls to the scenario zone.
  const [scrollToZone, setScrollToZone] = useState(0);
  // The scenario zone starts closed below the saved figures; "Model this contribution" opens it.
  const [isZoneOpen, setIsZoneOpen] = useState(false);
  const { hash } = useLocation();
  // Today is read once, when the page first renders, for the tax year the figures use.
  const [today] = useState(() => new Date());

  // Every saved figure, the "UK pension rules" lines and the £100,000 line are the engine's
  // Pension page sums (E12 S12), from this page's loader data. A rate never answered is null and
  // reads "Not set" (owner decision 3, slice 6); no stand-in rate is ever used. The take-home tool
  // reads only answered pension facts (`takeHomeFacts`).
  const page = useMemo(
    () =>
      selectPensionPage({
        accounts,
        details: accountDetails,
        profile,
        fallbackProfile: userProfile,
        today,
      }),
    [accounts, accountDetails, profile, userProfile, today],
  );
  const { facts, takeHomeFacts, taxTrap, ownContribution } = page;
  const {
    annualSalary,
    hasSalary,
    savedEmployeePercent,
    savedEmployerPercent,
    employeePercent,
    methodSet,
    isSalarySacrifice,
    isSalarySacrificeEmployerNi,
  } = facts;

  // Scenario input lives in memory only: no storage, no URL, no network. Seeded from saved data.
  const scenarioSeed = useMemo(() => ({ contributionPercent: employeePercent }), [employeePercent]);
  const scenario = useScenarioState(scenarioSeed);

  // A self-employed person changes the pounds they pay in, not a rate (decision D-8-A).
  const savedOwnMonthly = ownContribution?.savedMonthly ?? 0;
  const ownSeed = useMemo(() => ({ monthly: savedOwnMonthly }), [savedOwnMonthly]);
  const ownScenario = useScenarioState(ownSeed);

  // With a salary, the total needs both rates: one that is not set makes it unknown, never 0.
  const monthlyTotal = page.monthlyTotal;
  // No checklist write here: the Dashboard reads the pension step as done once a pot exists, so
  // opening this page never writes to the profile (LD-2, CS-6).

  // What a save sends (clamps, two places, the method only when changed) is the engine's.
  const handleSaveDetails = async (values: PensionDetailsSaveValues) => {
    await updateProfile(pensionDetailsSaveBody(values));
  };

  // The dashboard links to #pension-details: scroll to the section and move focus to its heading.
  useEffect(() => {
    // nosemgrep: ajinabraham.njsscan.crypto.timing_attack_node.node_timing_attack -- hash is the public URL fragment compared in the browser, not a secret
    if (hash !== "#pension-details") {
      return;
    }
    const frame = requestAnimationFrame(() => {
      document.getElementById("pension-details")?.scrollIntoView?.({ block: "start" });
      document.getElementById("pension-details-title")?.focus?.({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  useEffect(() => {
    if (scrollToZone === 0) {
      return;
    }
    document.getElementById(PENSION_SCENARIO_ZONE_ID)?.scrollIntoView?.({ block: "start" });
  }, [scrollToZone]);

  // One source for the £100,000 line and its "Model this contribution" seed: the saved profile,
  // the same figures the zone projects from, so the seeded contribution lands at £100,000. The
  // region is the saved one too (PP-9); without a saved region the rates are the labelled
  // England, Wales and Northern Ireland assumption. Saved figures only, never scenario inputs.
  const { knownRegion, showTrapNote } = taxTrap;

  // Seeds the zone's contribution input only. Nothing is saved (advice boundary R5).
  const handleModelTaxTrapContribution = (contributionReq: number) => {
    if (ownContribution) {
      const monthly = ownContribution.savedMonthly + ownMonthlyPaymentFor(contributionReq, today);
      ownScenario.set("monthly", Math.min(monthly, ownContribution.maxMonthly));
    } else {
      const percent = trapContributionPercent(employeePercent, annualSalary, contributionReq);
      if (percent === null) {
        return;
      }
      scenario.set("contributionPercent", percent);
    }
    setIsZoneOpen(true);
    setScrollToZone((n) => n + 1);
  };

  const openAddPot = () => setIsAddModalOpen(true);
  // "?add=1" (the phone quick action "Add a pension pot") opens the add dialog.
  useAddParam(openAddPot);
  // The page's main action, decided once: on "Your pots" from md, in the phone quick actions
  // menu below md.
  const pageActions: Array<PageAction> = [
    {
      id: "pension-add-pot",
      label: PENSION.addPot,
      icon: Plus,
      onSelect: openAddPot,
      quickAction: "addPensionPot",
    },
  ];
  const dialog = (
    <AddPensionAccountDialog
      isOpen={isAddModalOpen}
      paysOwnPension={ownContribution !== null}
      onClose={() => setIsAddModalOpen(false)}
    />
  );

  // Nothing saved yet: the header and one prompt, with no strip, zone or drawer (E16 P12.2).
  if (page.isEmpty) {
    return (
      <PageBody>
        <PageHeader
          titleAside={<PageHelp page="pension" />}
          illustration="empty-pension"
          title={PENSION.title}
        />
        <EmptyState
          action={
            <Button type="button" onClick={openAddPot}>
              <Icon icon={Plus} size="sm" />
              {PENSION.addPot}
            </Button>
          }
          description={PENSION.emptyDescription}
          headingLevel="h2"
          title={PENSION.emptyTitle}
        />
        {dialog}
      </PageBody>
    );
  }

  return (
    <PageBody>
      <PageHeader
        titleAside={<PageHelp page="pension" />}
        pageActions={pageActions}
        // The page icon, empty or filled in; the empty state has none, so one is in view.
        illustration="empty-pension"
        subtitle={PENSION.description}
        title={PENSION.title}
      />

      <PensionSummary
        includesPotPayments={page.includesPotPayments}
        monthlyTotal={monthlyTotal}
        paysOwnPension={ownContribution !== null}
        potsCount={page.pots.length}
        ratesNotSet={page.ratesNotSet}
        totalValue={page.potsTotal}
        workings={{ totalValue: page.potsWorking, monthlyTotal: page.monthlyWorking }}
        onAddPot={openAddPot}
      />

      {loaderData?.balanceLine ? (
        <AccountLineChart domain="pension" id="pension-over-time" ranges={loaderData.balanceLine} />
      ) : null}

      {ownContribution ? (
        <OwnPensionDetails
          income={hasSalary ? annualSalary : null}
          pageActions={pageActions}
          savedPercent={employeePercent}
        >
          <PensionAccountsList accounts={page.pots} paysFromSalary={page.paysFromSalary} />
        </OwnPensionDetails>
      ) : (
        <PensionDetails
          annualSalary={annualSalary}
          employeePercent={savedEmployeePercent}
          employerPercent={savedEmployerPercent}
          hasSalary={hasSalary}
          isEditing={isEditingDetails}
          isSalarySacrifice={isSalarySacrifice}
          isSalarySacrificeEmployerNi={isSalarySacrificeEmployerNi}
          methodSet={methodSet}
          onEditingChange={(editing) => {
            if (!editing || !saidNotSaved()) {
              setIsEditingDetails(editing);
            }
          }}
          onSave={handleSaveDetails}
          pageActions={pageActions}
        >
          <PensionAccountsList accounts={page.pots} paysFromSalary={page.paysFromSalary} />
        </PensionDetails>
      )}

      {ownContribution ? (
        <OwnContributionScenario
          hasIncome={hasSalary}
          noticeAbove={Boolean(loaderData?.balanceLine?.year.ahead.length)}
          open={isZoneOpen}
          own={ownContribution}
          scenario={ownScenario}
          showsOtherTaxFigure={showTrapNote}
          takeHomeFacts={takeHomeFacts}
          today={today}
          onOpenChange={setIsZoneOpen}
        />
      ) : (
        <PensionContributionScenario
          hasSalary={hasSalary}
          open={isZoneOpen}
          salary={annualSalary}
          savedEmployeePercent={employeePercent}
          scenario={scenario}
          noticeAbove={Boolean(loaderData?.balanceLine?.year.ahead.length)}
          showsOtherTaxFigure={showTrapNote}
          takeHomeFacts={takeHomeFacts}
          onOpenChange={setIsZoneOpen}
        />
      )}

      {/* Personal Allowance taper (E31, ruling 6): one factual line after the main content, and
          only when saved adjusted net income is in the engine's alert band. Never a banner or a
          heading, never gated on scenario inputs. */}
      {showTrapNote && (
        <div className={trapLine} data-testid="pension-trap-note" id="pension-trap-note">
          <p className={trapText}>
            {taxTrap.sentence}
            {/* The rates assumption sits behind the "i" (owner item 23); its link is in the popover. */}
            {!knownRegion && (
              <>
                {" "}
                <InfoTip id="pension-trap-region-info" term={TRAP.regionTerm}>
                  {REGION_ASSUMPTION_LABEL}{" "}
                  <Link to={REGION_SETTINGS_PATH} className={regionLinkStyle}>
                    {TRAP.setRegion}
                  </Link>
                </InfoTip>
              </>
            )}
          </p>
          {taxTrap.analysis.isInTaxTrap && (
            <p className={trapText}>
              {(ownContribution ? ownTaxTrapContributionSentence : taxTrapContributionSentence)(
                taxTrap.analysis.contributionRequiredToEscapeGbp,
                formatCurrency,
              )}{" "}
              <Button
                size="sm"
                type="button"
                variant="outline"
                onClick={() =>
                  handleModelTaxTrapContribution(taxTrap.analysis.contributionRequiredToEscapeGbp)
                }
              >
                {TRAP.model}
              </Button>
            </p>
          )}
        </div>
      )}

      <PensionRules
        annualPaidIn={page.annualPaidIn}
        isSalarySacrifice={isSalarySacrifice}
        methodSet={methodSet}
        passEmployerNi={isSalarySacrificeEmployerNi}
        paysOwnPension={ownContribution !== null}
      />

      <p
        className={retirementLine}
        data-testid="pension-retirement-link"
        id="pension-retirement-link"
      >
        {RETIREMENT.sentence}{" "}
        <Link className={retirementLink} to={RETIREMENT_PATH}>
          {RETIREMENT.link}
        </Link>
      </p>

      {dialog}
    </PageBody>
  );
};

export default PensionContainer;
