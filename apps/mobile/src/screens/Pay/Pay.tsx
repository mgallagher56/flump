import {
  DETAILS,
  HERO,
  missingFactsPrompt,
  HOURS_LOG,
  PAY,
  PAY_DETAILS,
  PAY_PART_LABELS,
  payDayLine,
  payDayNote,
  sharePercent,
  STRIP,
  taxEstimateNote,
  THIRD_CARD_LABELS,
  ZONE,
  zoneAnnouncement,
  zoneSummaryModified,
  zoneSummarySaved,
} from "@flump/copy/pay";
import { SAVE } from "@flump/copy/settings";
import {
  childBenefitStartingIncome,
  DEFAULT_PAY_CHANGE,
  payChangeMin,
  payFrequencyFromApi,
  savedChildBenefitChildren,
  selectPayChange,
  selectPayDayFigures,
} from "@flump/finance-engine/pay";
import type { MonthlyPayParts, PayDayFigures, PayPage } from "@flump/finance-engine/pay";
import { getUkCalendarDate } from "@flump/finance-engine/pay";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Linking } from "react-native";
import { Button } from "../../components/Button/Button";
import { ChildBenefit } from "../../components/ChildBenefit/ChildBenefit";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../../components/DataList/DataList";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HoursLog } from "../../components/HoursLog/HoursLog";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { formatWholePounds } from "../../components/Money/Money";
import { ParentalLeavePlanner } from "../../components/ParentalLeavePlanner/ParentalLeavePlanner";
import { PayChangeTool } from "../../components/PayChangeTool/PayChangeTool";
import { PayDetailsForm } from "../../components/PayDetailsForm/PayDetailsForm";
import type {
  PayDetailsUpdate,
  PayDetailsValues,
} from "../../components/PayDetailsForm/PayDetailsForm";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useUkRules } from "../../country/ukRules";
import { useHouseholdChildBenefit } from "../../data/household";
import { isFeatureOn, useFeatures } from "../../data/features";
import { PROFILE_ROW } from "../../data/outbox";
import { useNotSentNote, useOutboxContext } from "../../data/OutboxProvider";
import { CHILD_BENEFIT_FIELDS, PAY_PROFILE_FIELDS } from "../../data/pay";
import type { PayProfile } from "../../data/pay";
import { isHoursOverlap, usePayHoursChanges, usePayHoursList } from "../../data/payHours";
import { useProfile, useSaveProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { usePayData } from "../../features/pay/usePayData";
import type { PayDataState } from "../../features/pay/usePayData";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Pay.styles";

/** The Pay tab sits under the tab header and above the tab bar, which pad the top and bottom. */
const TAB_EDGES = ["right", "left"] as const;
/** What the page is worked out from that a change waiting on this phone can be to: its pay fields. */
const PAY_ROWS = [{ row: PROFILE_ROW, fields: PAY_PROFILE_FIELDS }];
const CHILD_BENEFIT_ROWS = [{ row: PROFILE_ROW, fields: CHILD_BENEFIT_FIELDS }];

/** The website pages the Pay tab links to: what the app does not have. */
export interface PayWebLinks {
  /** Web's "Your age and pay", where the year of birth is changed (S12). */
  ageAndPay: WebLink;
}

export interface PayProps {
  /** Sign out, offered by the terms screen. */
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  links: PayWebLinks;
  /** Opens the app's own Pension page for employer contributions. */
  onOpenPension: () => void;
  /** Opens Savings, where goals are, from "Parental leave pay". */
  onOpenSavings: () => void;
  /** The link under "Change your pay": the app's pay rise calculator, handed this page's saved details (S14). */
  onOpenPayCalculator: (page: PayPage) => void;
  /** Opens the pay details sheet once (for example from Budget's "Add your salary"). */
  openDetails?: boolean;
  /**
   * Called once `openDetails` opened the sheet, or was dropped (offline, or Pay not set up), so the
   * route forgets the request and a later visit never opens the sheet unexpectedly.
   */
  onDetailsOpened?: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

const open = (link: WebLink) => () => void Linking.openURL(link.url);

/**
 * The Pay tab (E12 S13, plan 9.10d): web's Take-home pay page for the same profile. The prompts
 * (no salary, missing facts, a refused year), the typed take-home, or the estimate: the rates
 * sentence, the hero "Monthly take-home pay" marked "Unverified estimate" with its working, the
 * strip of three with theirs, "Show details" and the pay rise what-if closed under the saved
 * figures, in web's order and words. "Edit pay details" opens the details sheet, which saves the
 * six facts the estimate needs. Every figure comes from the engine (`selectPayPage`,
 * `selectPayChange`); tax is never shown in a warning colour.
 */
export function Pay({
  onSignOut,
  marketingOrigin,
  links,
  onOpenPension,
  onOpenSavings,
  onOpenPayCalculator,
  openDetails = false,
  onDetailsOpened,
  now = () => new Date(),
}: PayProps) {
  const data = usePayData(now);
  const ukRules = useUkRules();
  const profile = useProfile();
  const onRefresh = () => profile.refetch().then(() => undefined);
  const skeleton = useDelayedLoading(data.status === "loading");
  // "Saved" and a save's error sit in the flow at the top of the page: scroll back to them.
  const screenRef = useRef<ScreenHandle>(null);
  const showMessages = useCallback(() => screenRef.current?.scrollToTop(), []);
  // Not set up: there is no sheet to open, so the request is dropped, never kept for later.
  const notSetUp = data.status === "notSetUp";
  useEffect(() => {
    if (openDetails && notSetUp) {
      onDetailsOpened?.();
    }
  }, [openDetails, notSetUp, onDetailsOpened]);
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={TAB_EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={TAB_EDGES} />;
  }
  return (
    <Screen edges={TAB_EDGES} column="wide" testID="pay" onRefresh={onRefresh} ref={screenRef}>
      {/* The title is the header's page title (AppHeader). */}
      <Text color="secondary">{ukRules ? PAY.description : PAY.descriptionOutsideUk}</Text>
      <Body
        data={data}
        skeleton={skeleton}
        links={links}
        onOpenPension={onOpenPension}
        onOpenSavings={onOpenSavings}
        onOpenPayCalculator={onOpenPayCalculator}
        openDetails={openDetails}
        onDetailsOpened={onDetailsOpened}
        onMessage={showMessages}
      />
    </Screen>
  );
}

function Body({
  data,
  skeleton,
  links,
  onOpenPension,
  onOpenSavings,
  onOpenPayCalculator,
  openDetails,
  onDetailsOpened,
  onMessage,
}: {
  data: Exclude<PayDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  links: PayWebLinks;
  onOpenPension: () => void;
  onOpenSavings: () => void;
  onOpenPayCalculator: (page: PayPage) => void;
  openDetails: boolean;
  onDetailsOpened?: () => void;
  onMessage: () => void;
}) {
  if (data.status === "error") {
    // Never a salary prompt or £0 for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={PAY.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="pay-error"
        retryTestID="pay-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={HERO.label}
        value={null}
        loading
        loadingLabel={PAY.loading}
        testID="pay-hero-loading"
      />
    ) : null;
  }
  return (
    <Ready
      data={data}
      links={links}
      onOpenPension={onOpenPension}
      onOpenSavings={onOpenSavings}
      onOpenPayCalculator={onOpenPayCalculator}
      openDetails={openDetails}
      onDetailsOpened={onDetailsOpened}
      onMessage={onMessage}
    />
  );
}

type ReadyData = Extract<PayDataState, { status: "ready" }>;

/** "Saved", with a count so the same words are read again. */
interface ToastState {
  message: string;
  count: number;
}

/** The saved facts as the details sheet starts from them: unanswered stays not set. */
function detailsFrom(facts: PayProfile): PayDetailsValues {
  return {
    annualSalary: facts.annualSalary ?? null,
    monthlyTakeHome: facts.monthlyTakeHome ?? null,
    payFrequency: payFrequencyFromApi(facts),
    payBasis: facts.payBasis === "hourly" ? "hourly" : "salary",
    hourlyRate: facts.hourlyRate ?? null,
    usualHoursAWeek: facts.usualHoursAWeek ?? null,
    loggedHoursAWeek: facts.loggedHoursAWeek ?? null,
    payDayAmount: facts.payDayAmount ?? null,
    employmentType: facts.employmentType ?? "",
    taxRegion: facts.taxRegion ?? "",
    studentLoanPlans: facts.studentLoanPlans ?? null,
    pensionPercent: facts.pensionPercent ?? null,
    isSalarySacrifice: facts.isSalarySacrifice ?? null,
  };
}

/** The answer is in the query cache; the log only waits for it. */
const NOTHING_BACK = (): void => undefined;

/** The hours log, for people paid by the hour: it reads only for them, and only online. */
function HoursLogSection({
  offline,
  usualHoursAWeek,
}: {
  offline: boolean;
  usualHoursAWeek: number | null;
}) {
  const list = usePayHoursList(!offline);
  const { add, remove } = usePayHoursChanges();
  const [today] = useState(() => getUkCalendarDate(new Date()));
  return (
    <HoursLog
      list={list.data ?? null}
      loadError={list.error && !list.data ? HOURS_LOG.loadFailed : null}
      usualHoursAWeek={usualHoursAWeek}
      today={today}
      offline={offline}
      onAdd={(input) =>
        add.mutateAsync(input).then(NOTHING_BACK, (error: unknown) => {
          throw new Error(isHoursOverlap(error) ? HOURS_LOG.overlap : HOURS_LOG.saveFailed, {
            cause: error,
          });
        })
      }
      onRemove={(id) => remove.mutateAsync(id).then(NOTHING_BACK)}
    />
  );
}

/**
 * Child Benefit and its charge (UK), from the saved number of children and the saved pay. Whose
 * income is higher in the household is asked only once the section is opened, and only online, as web.
 */
function ChildBenefitSection({
  page,
  savedChildren,
  shellOffline,
  offline,
}: {
  page: PayPage;
  savedChildren: number;
  /** No connection: the household is not asked. */
  shellOffline: boolean;
  /** No connection and nothing kept to send later: Save waits. */
  offline: boolean;
}) {
  const save = useSaveProfile();
  const [opened, setOpened] = useState(false);
  const onOpened = useCallback(() => setOpened(true), []);
  const household = useHouseholdChildBenefit({ enabled: opened && !shellOffline });
  const checking = !shellOffline && (!opened || household.waiting);
  const notSent = useNotSentNote(CHILD_BENEFIT_ROWS);
  const startingIncome = useMemo(
    () => childBenefitStartingIncome(page.facts, page.taxYear),
    [page],
  );
  return (
    <ChildBenefit
      savedChildren={savedChildren}
      startingIncome={startingIncome}
      householdHigherIncome={checking ? "checking" : household.higherIncome}
      onOpened={onOpened}
      taxYear={page.taxYear}
      notSent={notSent}
      offline={offline}
      onSave={(childBenefitChildren) => save({ childBenefitChildren })}
    />
  );
}

function Ready({
  data,
  links,
  onOpenPension,
  onOpenSavings,
  onOpenPayCalculator,
  openDetails,
  onDetailsOpened,
  onMessage,
}: {
  data: ReadyData;
  links: PayWebLinks;
  onOpenPension: () => void;
  onOpenSavings: () => void;
  onOpenPayCalculator: (page: PayPage) => void;
  openDetails: boolean;
  onDetailsOpened?: () => void;
  onMessage: () => void;
}) {
  const { page, rates, facts } = data;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Saved figures shown offline (E12 S7): on a phone that keeps changes to send later (11 December
  // 2026) Edit pay details works and Save keeps the change here; otherwise there is no Edit pay
  // details and no sheet, and a sheet already open when the connection drops keeps what was typed
  // while Save waits for the connection. The what-if stays, as it sends nothing.
  const shellOffline = useContext(ShellContext)?.offline ?? false;
  const keepsEdits = useOutboxContext() !== null;
  const savesLater = shellOffline && keepsEdits;
  const offline = shellOffline && !keepsEdits;
  const [sheetOpen, setSheetOpen] = useState(false);
  // Settings' "Edit pay details": the sheet opens once per param, decided during render (React's
  // "adjusting state when a prop changes"), so no effect sets state.
  const [detailsRequest, setDetailsRequest] = useState(false);
  if (openDetails !== detailsRequest) {
    setDetailsRequest(openDetails);
    // Offline nothing saves, so the request is dropped rather than opening the sheet later.
    if (openDetails && !offline) {
      setSheetOpen(true);
    }
  }
  // Clearing the param updates the parent, so it runs after commit, once per request.
  const detailsOpenedReported = useRef(false);
  useEffect(() => {
    if (!openDetails) {
      detailsOpenedReported.current = false;
      return;
    }
    if (detailsOpenedReported.current) {
      return;
    }
    detailsOpenedReported.current = true;
    onDetailsOpened?.();
  }, [openDetails, onDetailsOpened]);
  const [toast, setToast] = useState<ToastState | null>(null);
  useEffect(() => {
    if (toast) {
      onMessage();
    }
  }, [toast, onMessage]);
  const toasts = useRef(0);
  // A change to the pay details waiting on this phone: said under the hero and read with it.
  const notSent = useNotSentNote(PAY_ROWS);
  const edit = offline ? undefined : () => setSheetOpen(true);
  const { state, savedSalary } = page;

  const salaryCard = {
    key: "salary",
    label: STRIP.salary,
    value: savedSalary > 0 ? savedSalary : null,
    caption: STRIP.salaryCaption,
  };

  let body: ReactNode;
  if (state.kind === "noSalary") {
    body = (
      <HeroFigure
        label={HERO.label}
        value={null}
        emptyPrompt={HERO.noSalary}
        emptyAction={
          edit ? { label: HERO.addSalary, onPress: edit, testID: "pay-hero-action" } : undefined
        }
        status={notSent}
        testID="pay-hero"
      />
    );
  } else if (state.kind === "noTakeHome") {
    // Outside the UK take-home pay is only ever typed: no salary, tax or deductions are asked for.
    body = (
      <HeroFigure
        label={HERO.label}
        value={null}
        emptyPrompt={HERO.noTakeHome}
        emptyAction={
          edit ? { label: HERO.addTakeHome, onPress: edit, testID: "pay-hero-action" } : undefined
        }
        status={notSent}
        testID="pay-hero"
      />
    );
  } else if (state.kind === "missingFacts" || state.kind === "refused") {
    const missing = state.kind === "missingFacts";
    body = (
      <>
        <HeroFigure
          label={HERO.label}
          value={null}
          // Refused (Scottish rates not published for the year): the engine's one line.
          emptyPrompt={
            missing
              ? missingFactsPrompt(state.missingWords)
              : (state.notice ?? HERO.refusedFallback)
          }
          emptyAction={
            missing && edit
              ? { label: HERO.addDetails, onPress: edit, testID: "pay-hero-action" }
              : undefined
          }
          status={notSent}
          testID="pay-hero"
        />
        <KpiStrip items={[salaryCard]} testID="pay-figures" />
      </>
    );
  } else if (state.kind === "typed") {
    // A take-home typed as net pay: shown as entered, not an estimate. Tax, National Insurance and
    // pension need pay before tax, so the strip is one prompt to add the salary (web's rule).
    body = (
      <>
        <HeroFigure
          label={HERO.label}
          value={state.monthly}
          caption={HERO.typed}
          status={notSent}
          testID="pay-hero"
        />
        {page.worksOutPay ? (
          <EmptyState
            title={STRIP.typedPromptTitle}
            description={STRIP.typedPromptDescription}
            actions={
              edit ? [{ label: HERO.addSalary, onPress: edit, testID: "pay-add-salary" }] : []
            }
            testID="pay-figures-prompt"
          />
        ) : null}
      </>
    );
  } else {
    body = (
      <WorkedOut
        page={page}
        payDay={selectPayDayFigures(page.takeHome, payFrequencyFromApi(facts))}
        state={state}
        taxYear={rates.ratesYear}
        onOpenSavings={onOpenSavings}
        onOpenPayCalculator={onOpenPayCalculator}
        offline={shellOffline}
        notSent={notSent}
      />
    );
  }

  return (
    <>
      {toast ? <Toast key={toast.count} message={toast.message} testID="pay-toast" /> : null}
      {edit ? (
        <Button
          label={PAY.editDetails}
          variant="secondary"
          size="sm"
          style={styles.action}
          testID="pay-edit"
          onPress={edit}
        />
      ) : null}
      {state.kind === "workedOut" ? <TaxRatesStatusBanner rates={rates} /> : null}
      {body}
      {page.worksOutPay && facts.payBasis === "hourly" ? (
        <HoursLogSection offline={shellOffline} usualHoursAWeek={facts.usualHoursAWeek ?? null} />
      ) : null}
      {page.worksOutPay ? (
        <ChildBenefitSection
          page={page}
          savedChildren={savedChildBenefitChildren(facts.childBenefitChildren)}
          shellOffline={shellOffline}
          offline={offline}
        />
      ) : null}
      <DetailsSheet
        visible={sheetOpen}
        initial={detailsFrom(facts)}
        ukRules={page.worksOutPay}
        version={facts.updatedAt ?? null}
        offline={offline}
        savesLater={savesLater}
        links={links}
        onOpenPension={onOpenPension}
        onClose={() => setSheetOpen(false)}
        onSaved={(kept) => {
          setSheetOpen(false);
          toasts.current += 1;
          // What happened to this save (kept here, or sent), whatever the network.
          setToast({
            message: kept ? OFFLINE_EDITS.kept : SAVE.saved,
            count: toasts.current,
          });
        }}
      />
    </>
  );
}

type WorkedOutState = Extract<PayPage["state"], { kind: "workedOut" }>;

/** The order pay is taken, as web's table. */
const TABLE_ORDER: ReadonlyArray<keyof MonthlyPayParts> = [
  "incomeTax",
  "nationalInsurance",
  "pension",
  "studentLoan",
  "takeHome",
];

/**
 * Web's worked-out page: the hero, the strip, "Show details" and the what-if. The strip's first
 * card less the other two is the hero (to within the rounding the engine moves into the largest
 * part), and each figure opens its own working.
 */
function WorkedOut({
  page,
  payDay,
  state,
  taxYear,
  onOpenSavings,
  onOpenPayCalculator,
  offline,
  notSent,
}: {
  page: PayPage;
  /** One pay day's figures for pay every week, 2 weeks or 4 weeks; null when monthly. */
  payDay: PayDayFigures | null;
  state: WorkedOutState;
  taxYear: string;
  onOpenSavings: () => void;
  onOpenPayCalculator: (page: PayPage) => void;
  offline: boolean;
  /** "Not sent yet" while a change to the pay details waits on this phone. */
  notSent: string | null;
}) {
  const { strip, loanLeftOutNotice, otherAssumptions, payAfterPension, shareNotTakenHome } = state;
  const v = state.takeHome;
  const parts = v.monthlyParts;
  const w = v.workings;
  const features = useFeatures({ enabled: !offline });
  const [today] = useState(() => getUkCalendarDate(new Date()));
  const second =
    strip.kind === "taxAndNiThenDeductions"
      ? {
          key: "tax",
          label: STRIP.taxAndNi,
          value: strip.taxAndNationalInsurance,
          working: w.secondCard,
        }
      : strip.incomeTax === null
        ? // A part that is nothing reads "None", never £0.
          { key: "income-tax", label: STRIP.incomeTax, value: null, text: STRIP.none }
        : {
            key: "income-tax",
            label: STRIP.incomeTax,
            value: strip.incomeTax,
            working: w.secondCard,
          };
  const third =
    strip.kind === "taxAndNiThenDeductions"
      ? {
          key: "pension",
          label: THIRD_CARD_LABELS[strip.thirdCard],
          value: strip.deductions,
          working: w.thirdCard,
        }
      : strip.nationalInsurance === null
        ? { key: "ni", label: STRIP.nationalInsurance, value: null, text: STRIP.none }
        : {
            key: "ni",
            label: STRIP.nationalInsurance,
            value: strip.nationalInsurance,
            working: w.thirdCard,
          };
  // Web's table shows the parts that come off and the take-home, never a £0 row.
  const rows = TABLE_ORDER.filter((key) => key === "takeHome" || parts[key] > 0);
  return (
    <>
      <HeroFigure
        label={HERO.label}
        value={parts.takeHome}
        estimateLabel={HERO.estimateLabel}
        caption={loanLeftOutNotice ?? HERO.workedOut}
        working={w.takeHome}
        status={notSent}
        testID="pay-hero"
      />
      <KpiStrip
        items={[
          {
            key: "pay-before-tax",
            label: STRIP.payBeforeTax,
            value: w.payBeforeTax.total ?? null,
            caption: STRIP.payBeforeTaxCaption,
            working: w.payBeforeTax,
          },
          second,
          third,
        ]}
        testID="pay-figures"
      />
      <CollapsibleDrawer label={DETAILS.show} openLabel={DETAILS.show} testID="pay-details-drawer">
        <DataList
          caption={DETAILS.tableCaption}
          rows={rows.map((key) => ({
            id: key,
            label: PAY_PART_LABELS[key],
            figure: formatWholePounds(parts[key]),
          }))}
          testID="pay-parts"
        />
        {payDay ? (
          <>
            <Text textStyle="body.md" tabular testID="pay-day-figures">
              {payDayLine(payDay)}
            </Text>
            {payDayNote(payDay) ? (
              <Text textStyle="body.sm" color="secondary" testID="pay-day-note">
                {payDayNote(payDay)}
              </Text>
            ) : null}
          </>
        ) : null}
        <DataList
          rows={[
            {
              id: "share",
              label: DETAILS.shareNotTakenHome,
              figure: sharePercent(shareNotTakenHome),
              note: DETAILS.shareNotTakenHomeHint,
            },
            {
              id: "after-pension",
              label: DETAILS.payAfterPension,
              figure: formatWholePounds(payAfterPension),
              note: DETAILS.payAfterPensionHint,
            },
          ]}
          testID="pay-detail-figures"
        />
        <Text textStyle="body.sm" color="secondary" testID="pay-estimate-note">
          {taxEstimateNote(taxYear)}
        </Text>
        {otherAssumptions.map((a) => (
          <Text key={a} textStyle="body.sm" color="secondary">
            {a}
          </Text>
        ))}
      </CollapsibleDrawer>
      <PayRise
        page={page}
        savedSalary={page.savedSalary}
        onOpenPayCalculator={() => onOpenPayCalculator(page)}
      />
      {/* Off until it has been reviewed, so unknown flags count as off here. The flag is never on
          outside the UK (UK_ONLY_FEATURES), where this page has no worked-out pay. */}
      {features?.includes("parentalLeave") ? (
        <ParentalLeavePlanner
          page={page}
          today={today}
          onOpenSavings={isFeatureOn(features, "savingsGoals") ? onOpenSavings : undefined}
        />
      ) : null}
    </>
  );
}

/**
 * Web's "Estimate a change" with "Change your pay", closed under the saved figures. Its input
 * lives here only: it never reaches the hero, the strip, storage or the network. The link under it
 * opens the app's pay rise calculator with this page's saved details (S14 device check), where
 * the other salaries, bonuses and pension choices are, as web links to its calculator.
 */
function PayRise({
  page,
  savedSalary,
  onOpenPayCalculator,
}: {
  page: PayPage;
  savedSalary: number;
  onOpenPayCalculator: () => void;
}) {
  const [change, setChange] = useState<number | null>(DEFAULT_PAY_CHANGE);
  const payChange = useMemo(() => selectPayChange(page, change ?? 0), [page, change]);
  const monthly = payChange?.monthly ?? 0;
  const modified = change !== DEFAULT_PAY_CHANGE;
  return (
    <ScenarioZone
      title={ZONE.title}
      intro={ZONE.intro}
      collapsible
      showLabel={ZONE.show}
      summary={
        modified && payChange !== null && monthly !== 0
          ? zoneSummaryModified(payChange.held, monthly)
          : zoneSummarySaved(savedSalary)
      }
      isModified={modified}
      onReset={() => setChange(DEFAULT_PAY_CHANGE)}
      announcement={modified ? zoneAnnouncement(monthly) : ""}
      noticeLead={ZONE.unverifiedBanner}
      footer={
        <Button
          label={ZONE.calculator}
          variant="link"
          size="sm"
          accessibilityRole="link"
          testID="pay-calculator-link"
          onPress={onOpenPayCalculator}
        />
      }
      testID="pay-what-if"
    >
      <PayChangeTool
        change={change}
        min={payChangeMin(savedSalary)}
        payChange={payChange}
        onChangeChange={setChange}
      />
    </ScenarioZone>
  );
}

/** Whether the phone asks for less motion: the sheet then appears without sliding. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (live) {
          setReduce(on);
        }
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** A link in the sheet to a page the app does not have, saying truthfully where it goes. */
const website = (link: WebLink, label: string, testID: string) => ({
  label: link.exact ? label : OPEN_FLUMP_WEBSITE,
  accessibilityLabel: websiteButtonName(link, label),
  onPress: open(link),
  testID,
});

/** The pay details form in a native sheet. Each opening starts from the saved facts. */
function DetailsSheet({
  visible,
  onClose,
  ...content
}: {
  visible: boolean;
  initial: PayDetailsValues;
  ukRules: boolean;
  version: string | null;
  offline: boolean;
  savesLater: boolean;
  links: PayWebLinks;
  onOpenPension: () => void;
  onClose: () => void;
  /** `kept`: the change was kept on this phone to send later, not sent. */
  onSaved: (kept: boolean) => void;
}) {
  const reduceMotion = useReduceMotion();
  // Saving is held by the content, mounted only while the sheet shows; Android's back button is
  // ignored while a save runs.
  const [saving, setSaving] = useState(false);
  return (
    <SheetModal
      visible={visible}
      animationType={reduceMotion ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : onClose}
    >
      {visible ? <SheetContent {...content} onClose={onClose} onSaving={setSaving} /> : null}
    </SheetModal>
  );
}

/** The form and its save through the one profile write (`PATCH /user-profile` with `If-Match`). */
function SheetContent({
  initial,
  ukRules,
  version,
  offline,
  savesLater,
  links,
  onOpenPension,
  onClose,
  onSaved,
  onSaving,
}: {
  initial: PayDetailsValues;
  ukRules: boolean;
  /** The saved profile's `updatedAt`: the form starts again from what is saved when it moves. */
  version: string | null;
  offline: boolean;
  /** Offline on a phone that keeps changes: Save keeps the change here to send later. */
  savesLater: boolean;
  links: PayWebLinks;
  onOpenPension: () => void;
  onClose: () => void;
  onSaved: (kept: boolean) => void;
  onSaving: (saving: boolean) => void;
}) {
  const save = useSaveProfile();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sheetScroll = useRef<ScreenHandle>(null);

  const submit = async (update: PayDetailsUpdate) => {
    if (offline) {
      return;
    }
    setSaving(true);
    onSaving(true);
    setError(null);
    const result = await save(update);
    setSaving(false);
    onSaving(false);
    if (result === "saved" || result === "kept") {
      onSaved(result === "kept");
      return;
    }
    setError(result === "conflict" ? SAVE.conflict : SAVE.failed);
    sheetScroll.current?.scrollToTop();
  };

  return (
    <Screen testID="pay-details-sheet" keyboardAware sheet ref={sheetScroll}>
      {/* After a 412 the profile is read again; keyed on its version, the form shows that latest
          version (the conflict words stay, held here), so the next Save cannot overwrite it. */}
      <PayDetailsForm
        ukRules={ukRules}
        key={version ?? ""}
        initial={initial}
        saving={saving}
        error={error}
        offline={offline}
        savesLater={savesLater}
        onSave={(update) => void submit(update)}
        onCancel={onClose}
        elsewhere={[
          website(links.ageAndPay, PAY_DETAILS.ageAndPayOnWebsite, "pay-details-age-and-pay"),
          // Your pension works from UK rules, so it is not open elsewhere.
          ...(ukRules
            ? [
                {
                  label: PAY_DETAILS.openPension,
                  // Leaving closes the sheet: never while a save runs, which would drop its result.
                  disabled: saving,
                  onPress: () => {
                    onClose();
                    onOpenPension();
                  },
                  testID: "pay-details-pension-link",
                },
              ]
            : []),
        ]}
      />
    </Screen>
  );
}
