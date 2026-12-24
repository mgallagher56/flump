import {
  contributionInputError,
  inPots,
  OWN_PENSION,
  ownInputError,
  PENSION,
  RETIREMENT,
  SUMMARY,
  TAKE_HOME,
  takeHomeAnnouncement,
  TRAP,
  ZONE,
} from "@flump/copy/pension";
import type { AccountLines } from "@flump/finance-engine/accounts";
import {
  contributionChangeYearly,
  contributionInputMax,
  contributionMonthlyFromPercent,
  contributionSliderHelper,
  ownContributionHelper,
  ownMonthlyPaymentFor,
  ownPensionZoneSummary,
  ownTaxTrapContributionSentence,
  pensionDetailsSaveBody,
  pensionZoneSummary,
  selectContributionChange,
  selectOwnContributionChange,
  taxTrapContributionSentence,
  trapContributionPercent,
} from "@flump/finance-engine/pension";
import type {
  PensionDetailsSaveValues,
  PensionPage,
  PensionPagePot,
} from "@flump/finance-engine/pension";
import { useContext, useMemo, useState } from "react";
import { View } from "react-native";
import { AccountLineChart } from "../../components/AccountLineChart/AccountLineChart";
import { Button } from "../../components/Button/Button";
import { ContributionWhatIf } from "../../components/ContributionWhatIf/ContributionWhatIf";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InfoTip } from "../../components/InfoTip/InfoTip";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { formatWholePounds } from "../../components/Money/Money";
import { OwnPensionDetails } from "../../components/OwnPensionDetails/OwnPensionDetails";
import { PensionDetails } from "../../components/PensionDetails/PensionDetails";
import { PensionRules } from "../../components/PensionRules/PensionRules";
import { PotList } from "../../components/PotList/PotList";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { useCheckInQueries } from "../../data/checkIn";
import { PROFILE_ROW } from "../../data/outbox";
import { useNotSentNote, useOutboxContext } from "../../data/OutboxProvider";
import { PENSION_PROFILE_FIELDS, useSaveProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { usePensionData } from "../../features/pension/usePensionData";
import type { PensionDataState } from "../../features/pension/usePensionData";
import { usePageActions } from "../../navigation/pageActions";
import { ShellContext } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Pension.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface PensionProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** Opens Pay's Edit pay details sheet in the app. */
  onOpenPayDetails: () => void;
  /** Opens S8's account form to add a pension pot. */
  onAddPot: () => void;
  /** Opens S8's account form for this pot; delete sits inside it. */
  onEditPot: (id: string) => void;
  /** Opens the app's Retirement plan page (S21). */
  onOpenRetirement: () => void;
  /** Opens Self Assessment, where a self-employed person records what they paid. */
  onOpenSelfAssessment: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Your pension (E12 S12, plan 9.10e): web's Pension page for the same rows, in its order: the line
 * under the header's title and "Add pension pot", the hero "Total in your pots", the one cell
 * "Going in each month" (or web's prompt, never £0), "Your pots" with the pots and the salary and
 * contributions, the contribution what-if closed under them, the £100,000 line only in the engine's
 * alert band, then "UK pension rules" and the way to the retirement plan. Every figure and every
 * sentence with a threshold in it comes from the engine. Pots are added and edited through S8's
 * account form; the salary and contributions through the profile save.
 */
export function Pension({
  onSignOut,
  marketingOrigin,
  onOpenPayDetails,
  onAddPot,
  onEditPot,
  onOpenRetirement,
  onOpenSelfAssessment,
  now = () => new Date(),
}: PensionProps) {
  const data = usePensionData(now);
  const { refreshAll } = useCheckInQueries();
  const skeleton = useDelayedLoading(data.status === "loading");
  const offline = useContext(ShellContext)?.offline ?? false;
  // An edit to a pot made from here and kept on this phone is said once back here.
  const kept = useKeptAccountNotice();
  // The page's main action lives in the quick actions plus menu ("On this page"), once the page
  // has read, never offline.
  usePageActions(
    offline || data.status !== "ready"
      ? []
      : [{ id: "add-pot", label: PENSION.addPot, onPress: onAddPot, sameAs: "addPensionPot" }],
  );
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  const page = data.status === "ready" ? data.page : null;
  return (
    <Screen edges={EDGES} column="wide" testID="pension" onRefresh={refreshAll}>
      {/* The title is the header's page title. With nothing saved the empty state explains. */}
      {page && !page.isEmpty ? <Text color="secondary">{PENSION.description}</Text> : null}
      {kept ? <Toast key={kept.count} message={kept.message} testID="pension-kept" /> : null}
      <Body
        data={data}
        skeleton={skeleton}
        onOpenPayDetails={onOpenPayDetails}
        onAddPot={onAddPot}
        onEditPot={onEditPot}
        onOpenRetirement={onOpenRetirement}
        onOpenSelfAssessment={onOpenSelfAssessment}
      />
    </Screen>
  );
}

interface ReadyProps {
  onOpenPayDetails: () => void;
  onAddPot: () => void;
  onEditPot: (id: string) => void;
  onOpenRetirement: () => void;
  onOpenSelfAssessment: () => void;
}

function Body({
  data,
  skeleton,
  ...props
}: { data: Exclude<PensionDataState, { status: "notSetUp" }>; skeleton: boolean } & ReadyProps) {
  if (data.status === "error") {
    // Never "No pension pots yet" for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={PENSION.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="pension-error"
        retryTestID="pension-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={SUMMARY.total}
        value={null}
        loading
        loadingLabel={PENSION.loading}
        testID="pension-hero-loading"
      />
    ) : null;
  }
  // A typed figure is a percentage or pounds: a change of employment type starts the page again, so
  // one is never read as the other.
  return (
    <Ready
      key={data.page.ownContribution ? "own-pots" : "rates"}
      page={data.page}
      lines={data.lines}
      today={data.today}
      {...props}
    />
  );
}

/** What the person typed into the what-if, on screen only: never saved, never sent. */
interface ScenarioEdit {
  /**
   * What the input holds, a percentage of salary or a self-employed person's pounds a month: null
   * while blank or unreadable.
   */
  typed: number | null;
  /** Why the input cannot take it, or null. */
  error: string | null;
}

/** The account forms' money check, said under the salary field. */
const checkSalary = (value: number | null, text: string): string | null => {
  const problem = amountProblem(value, text);
  return problem ? amountProblemMessage(problem, false) : null;
};

function Ready({
  page,
  lines,
  today,
  onOpenPayDetails,
  onAddPot,
  onEditPot,
  onOpenRetirement,
  onOpenSelfAssessment,
}: { page: PensionPage; lines: AccountLines | null; today: Date } & ReadyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Restored offline (E12 S7): no add or pot edit, since each writes. The what-if stays. With
  // edits kept on the phone (the outbox), the details form saves through the profile save, which
  // keeps the change and sends it on reconnect.
  const offline = useContext(ShellContext)?.offline ?? false;
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = offline && keepsEdits;
  const detailsBlocked = offline && !keepsEdits;
  const saveProfile = useSaveProfile();
  // A change waiting on this phone to the profile fields the page reads or to a pot (an account):
  // said under the hero and read with it.
  const notSent = useNotSentNote([
    { row: PROFILE_ROW, fields: PENSION_PROFILE_FIELDS },
    ...page.pots.flatMap((pot: PensionPagePot & { id?: string }) => (pot.id ? [pot.id] : [])),
  ]);
  const [editingDetails, setEditingDetails] = useState(false);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [edit, setEdit] = useState<ScenarioEdit | null>(null);
  const { facts, taxTrap, ownContribution: own } = page;
  const { annualSalary, hasSalary, employeePercent } = facts;

  // The zone's figures are for what the input holds now, or the saved contribution. Never for the
  // last figure it could take: typing 5000 passes through 500, which nobody meant.
  const saved = own ? own.savedMonthly : employeePercent;
  const shown = edit ? edit.typed : saved;
  const usable = edit?.error ? null : shown;
  const illustrated = usable ?? saved;
  const isModified = illustrated !== saved;
  const max = own ? own.maxMonthly : contributionInputMax(employeePercent);
  const change = useMemo(
    () =>
      own
        ? selectOwnContributionChange(page.takeHomeFacts, own.savedMonthly, illustrated, {
            now: today,
          })
        : selectContributionChange(
            page.takeHomeFacts,
            contributionChangeYearly(annualSalary, illustrated, employeePercent),
            { now: today },
          ),
    [page.takeHomeFacts, own, annualSalary, illustrated, employeePercent, today],
  );
  const showsTax = hasSalary && change.isUnverified;
  const noticeLead = showsTax || taxTrap.showTrapNote ? TAKE_HOME.unverifiedLead : undefined;
  const announcement =
    isModified && change.figures ? takeHomeAnnouncement(change.figures.takeHomeMonthly) : "";

  const onContributionChange = (typed: number | null) => {
    if (typed === null) {
      setEdit({ typed: null, error: null });
      return;
    }
    const inRange = typed >= 0 && typed <= max;
    const fits = own ? inRange : inRange && Number.isInteger(typed * 2);
    const problem = own ? ownInputError(max) : contributionInputError(max);
    setEdit({ typed, error: fits ? null : problem });
  };

  // "Model this contribution": seeds the input only; nothing is saved (advice boundary R5).
  const modelTrapContribution = (required: number) => {
    const contribution = own
      ? Math.min(own.savedMonthly + ownMonthlyPaymentFor(required, today), own.maxMonthly)
      : trapContributionPercent(employeePercent, annualSalary, required);
    if (contribution === null) {
      return;
    }
    setEdit({ typed: contribution, error: null });
    setZoneOpen(true);
  };

  const onSave = (values: PensionDetailsSaveValues) => saveProfile(pensionDetailsSaveBody(values));
  const openDetailsForm = detailsBlocked ? undefined : () => setEditingDetails(true);

  if (page.isEmpty) {
    return (
      <EmptyState
        title={PENSION.emptyTitle}
        description={PENSION.emptyDescription}
        actions={
          offline ? [] : [{ label: PENSION.addPot, onPress: onAddPot, testID: "pension-empty-add" }]
        }
        testID="pension-empty"
      />
    );
  }

  const hasPots = page.pots.length > 0;
  // RawAccount's index signature widens the spread fields, so the pot is read as the engine's shape.
  const pots = page.pots.flatMap((pot: PensionPagePot & { id?: string; name?: string }) =>
    pot.id
      ? [
          {
            id: pot.id,
            name: pot.name ?? "",
            balance: pot.balance,
            isCurrent: pot.isCurrent,
            monthlyContribution: pot.monthlyContribution,
          },
        ]
      : [],
  );
  const noIncome = own ? OWN_PENSION.noIncome : ZONE.noSalary;
  const summaryOf = (contribution: number) =>
    own
      ? ownPensionZoneSummary(own.savedMonthly, contribution)
      : pensionZoneSummary(
          annualSalary,
          employeePercent,
          contribution,
          contribution !== employeePercent,
        );
  const zoneSummary = hasSalary ? summaryOf(illustrated) : noIncome;
  const zoneBasis = hasSalary ? summaryOf(saved) : noIncome;
  const goingInCaption = own
    ? OWN_PENSION.caption
    : page.includesPotPayments
      ? SUMMARY.captionWithPots
      : SUMMARY.caption;
  const potList = (
    <PotList
      pots={pots}
      paysFromSalary={page.paysFromSalary}
      onEdit={offline ? undefined : onEditPot}
    />
  );
  // What is missing for "Going in each month": a payment on a pot, the rates or the salary.
  const goingInPrompt = own
    ? OWN_PENSION.paymentsPrompt
    : page.ratesNotSet
      ? SUMMARY.ratesPrompt
      : SUMMARY.salaryPrompt;
  const addPotAction =
    offline || hasPots
      ? undefined
      : { label: PENSION.addPot, onPress: onAddPot, testID: "pension-figures-prompt" };
  const detailsAction = openDetailsForm
    ? {
        label: page.ratesNotSet ? SUMMARY.addRates : SUMMARY.updateDetails,
        onPress: openDetailsForm,
        testID: "pension-figures-prompt",
      }
    : undefined;

  return (
    <>
      <HeroFigure
        label={SUMMARY.total}
        value={hasPots ? page.potsTotal : null}
        caption={inPots(page.pots.length)}
        emptyPrompt={SUMMARY.heroEmptyPrompt}
        emptyAction={
          offline
            ? undefined
            : { label: PENSION.addPot, onPress: onAddPot, testID: "pension-hero-add" }
        }
        working={hasPots ? page.potsWorking : null}
        status={notSent}
        testID="pension-hero"
      />
      <KpiStrip
        items={
          page.monthlyTotal === null
            ? []
            : [
                {
                  key: "going-in",
                  label: SUMMARY.goingIn,
                  value: page.monthlyTotal,
                  caption: goingInCaption,
                  working: page.monthlyWorking,
                },
              ]
        }
        emptyPrompt={goingInPrompt}
        emptyAction={own ? addPotAction : detailsAction}
        testID="pension-figures"
      />
      {lines ? <AccountLineChart domain="pension" lines={lines} /> : null}
      {own ? (
        <OwnPensionDetails
          income={hasSalary ? annualSalary : null}
          savedPercent={employeePercent}
          onEditIncome={onOpenPayDetails}
          onOpenSelfAssessment={onOpenSelfAssessment}
        >
          {potList}
        </OwnPensionDetails>
      ) : (
        <PensionDetails
          hasSalary={hasSalary}
          annualSalary={annualSalary}
          employeePercent={facts.savedEmployeePercent}
          employerPercent={facts.savedEmployerPercent}
          isSalarySacrifice={facts.isSalarySacrifice}
          isSalarySacrificeEmployerNi={facts.isSalarySacrificeEmployerNi}
          methodSet={facts.methodSet}
          editing={editingDetails && !detailsBlocked}
          onEditingChange={setEditingDetails}
          onSave={detailsBlocked ? undefined : onSave}
          savesLater={savesLater}
          checkSalary={checkSalary}
        >
          {potList}
        </PensionDetails>
      )}
      {hasSalary ? (
        <ScenarioZone
          title={ZONE.title}
          intro={ZONE.intro}
          collapsible
          open={zoneOpen}
          onOpenChange={setZoneOpen}
          showLabel={own ? OWN_PENSION.show : ZONE.show}
          basis={zoneBasis}
          summary={zoneSummary}
          isModified={isModified || edit !== null}
          onReset={() => setEdit(null)}
          announcement={announcement}
          noticeLead={noticeLead}
          noticeAbove={Boolean(lines?.year.estimate)}
          testID="pension-what-if-zone"
        >
          <ContributionWhatIf
            unit={own ? "pounds" : "percent"}
            contribution={shown}
            onContributionChange={onContributionChange}
            inputError={edit?.error ?? null}
            inputHelper={
              usable === null
                ? undefined
                : own
                  ? ownContributionHelper(usable, edit !== null, today)
                  : contributionSliderHelper(
                      contributionMonthlyFromPercent(usable, { annualSalary }),
                      edit !== null,
                      formatWholePounds,
                    )
            }
            change={change}
            ratesContext={page.ratesContext}
            profileLink={{
              label: TAKE_HOME.editPayDetails,
              onPress: onOpenPayDetails,
            }}
            testID="pension-what-if"
          />
        </ScenarioZone>
      ) : (
        // No salary: the zone asks for it and has no input, as web's.
        <ScenarioZone
          title={ZONE.title}
          intro={ZONE.intro}
          basis={noIncome}
          noticeLead={taxTrap.showTrapNote ? TAKE_HOME.unverifiedLead : undefined}
          noticeAbove={Boolean(lines?.year.estimate)}
          testID="pension-what-if-zone"
        >
          {own || openDetailsForm ? (
            <Button
              label={own ? OWN_PENSION.editIncomePhone : SUMMARY.updateDetails}
              variant="link"
              size="sm"
              style={styles.action}
              testID="pension-what-if-add-salary"
              onPress={own ? onOpenPayDetails : openDetailsForm}
            />
          ) : null}
        </ScenarioZone>
      )}
      {taxTrap.showTrapNote ? (
        // The Personal Allowance taper (E31, ruling 6): one factual line after the main content,
        // only in the engine's alert band on saved figures. Never a banner or a heading.
        <View style={styles.trap} testID="pension-trap-note">
          <Text tabular>{taxTrap.sentence}</Text>
          {taxTrap.knownRegion === null ? (
            <InfoTip
              term={TRAP.regionTerm}
              body={TRAP.regionAssumption}
              content={
                <View style={styles.trap}>
                  <Text textStyle="body.sm">{TRAP.regionAssumption}</Text>
                  <Button
                    label={TRAP.setRegion}
                    variant="link"
                    accessibilityRole="link"
                    size="sm"
                    style={styles.action}
                    testID="pension-trap-region"
                    onPress={onOpenPayDetails}
                  />
                </View>
              }
              testID="pension-trap-region-info"
            >
              <Text textStyle="body.sm" color="secondary">
                {TRAP.regionTerm}
              </Text>
            </InfoTip>
          ) : null}
          {taxTrap.analysis.isInTaxTrap ? (
            <>
              <Text tabular testID="pension-trap-contribution">
                {(own ? ownTaxTrapContributionSentence : taxTrapContributionSentence)(
                  taxTrap.analysis.contributionRequiredToEscapeGbp,
                  formatWholePounds,
                )}
              </Text>
              {hasSalary ? (
                <Button
                  label={TRAP.model}
                  variant="outline"
                  size="sm"
                  style={styles.action}
                  testID="pension-trap-model"
                  onPress={() =>
                    modelTrapContribution(taxTrap.analysis.contributionRequiredToEscapeGbp)
                  }
                />
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
      <PensionRules lines={page.rulesLines} />
      <View style={styles.retirement} testID="pension-retirement">
        <Text>{RETIREMENT.sentence}</Text>
        <Button
          label={RETIREMENT.link}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.action}
          testID="pension-retirement-link"
          onPress={onOpenRetirement}
        />
      </View>
    </>
  );
}
