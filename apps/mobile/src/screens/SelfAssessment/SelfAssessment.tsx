import { sectionSwitchUpdate } from "@flump/api-contract";
import { mtdNoticeCopy } from "@flump/copy/mtdNotice";
import { PENSION_PAYMENT_FORM } from "@flump/copy/pensionPayments";
import {
  ADD_MENU,
  addableEstimateFact,
  allowanceLine,
  deleteAllRecordsFor,
  deleteTitle,
  EMPTY,
  ESTIMATE_MISSING_PROMPT,
  HERO,
  noticeLead,
  OFF,
  otherDatesHeading,
  PAGE,
  RECORD_FORM,
  RECORD_GROUP_LABEL,
  RECORDS,
  recordCount,
  recordTypeCounts,
  rentalShareWords,
  SOURCE_LABEL,
  sourceRecordsFor,
  SOURCES,
  STRIP,
  WORKINGS,
} from "@flump/copy/selfAssessment";
import {
  DELETE_TAX_YEAR,
  deletedPart,
  deleteTaxYearMessage,
  deleteTaxYearTitle,
  recordsDeleted,
  YEAR_BY_YEAR,
} from "@flump/copy/taxYearTools";
import {
  getCategoriesForSource,
  getTaxYearForRecordDate,
  isPersonalPensionRecord,
  isRecordActiveInTaxYear,
  PERSONAL_PENSION_CATEGORY,
  recordGroup,
  ratesContextForYear,
  estimateShareNotice,
  selectTaxPot,
  taxYearToParam,
} from "@flump/finance-engine/self-assessment";
import type {
  SelfAssessmentSourceRow,
  TaxPot,
  TaxSource,
} from "@flump/finance-engine/self-assessment";
import { formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { HistoryBars } from "../../components/HistoryBars/HistoryBars";
import { Icon } from "../../components/Icon/Icon";
import { IconTile } from "../../components/IconTile/IconTile";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { formatWholePounds, spokenPounds } from "../../components/Money/Money";
import { MtdNotice } from "../../components/MtdNotice/MtdNotice";
import { OptionList } from "../../components/OptionList/OptionList";
import { PaymentDates } from "../../components/PaymentDates/PaymentDates";
import { PensionPaymentForm } from "../../components/PensionPaymentForm/PensionPaymentForm";
import { PensionPaymentsCard } from "../../components/PensionPaymentsCard/PensionPaymentsCard";
import { Pressable } from "../../components/Pressable/Pressable";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { ReceiptViewerSheet } from "../../components/ReceiptViewerSheet/ReceiptViewerSheet";
import { receiptName } from "../../components/ReceiptViewerSheet/useReceiptViewer";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SectionIntro } from "../../components/SectionIntro/SectionIntro";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { useSheetAnimation } from "../../components/SheetModal/useSheetAnimation";
import { TaxPotCard } from "../../components/TaxPotCard/TaxPotCard";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { TaxRecordForm } from "../../components/TaxRecordForm/TaxRecordForm";
import type { TaxRecordDraft } from "../../components/TaxRecordForm/TaxRecordForm";
import { TaxRecordList } from "../../components/TaxRecordList/TaxRecordList";
import { TaxWorkings } from "../../components/TaxWorkings/TaxWorkings";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import type { ToastTone } from "../../components/Toast/Toast";
import { YearByYear } from "../../components/YearByYear/YearByYear";
import { CHECK_IN } from "../../copy/checkIn";
import { useFeatures } from "../../data/features";
import { PROFILE_ROW } from "../../data/outbox";
import { useNotSentNote } from "../../data/OutboxProvider";
import { TAX_POT_FIELDS } from "../../data/pay";
import { useSaveProfile } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import { taxReceiptPath } from "../../data/receiptFiles";
import type { ReceiptChange } from "../../data/receiptFiles";
import { receiptReadingFlagOn, useReceiptReadingClient } from "../../data/receiptReading";
import { useTaxRecordWrites } from "../../data/taxRecords";
import type {
  AppTaxRecord,
  ReceiptUploadResult,
  TaxRecordSaved,
  TaxRecordValues,
} from "../../data/taxRecords";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useSectionIntroProfile } from "../../features/intro/useSectionIntroProfile";
import { useReceiptNoticeShown } from "../../features/receipts/useReceiptNotice";
import type { ReceiptNotice } from "../../features/receipts/useReceiptNotice";
import { useReceiptPick } from "../../features/receipts/useReceiptPick";
import { useSelfAssessmentData } from "../../features/tax/useSelfAssessmentData";
import type { SelfAssessmentDataState } from "../../features/tax/useSelfAssessmentData";
import { ShellContext } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { CopyYearSheet } from "./CopyYearSheet";
import { FiguresToCheck } from "./FiguresToCheck";
import { createStyles } from "./SelfAssessment.styles";
import { useFiguresInProgress } from "./useFiguresInProgress";
import type { FiguresInProgress } from "./useFiguresInProgress";

/** A pushed page from More: the header pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface SelfAssessmentProps {
  onSignOut: () => void;
  marketingOrigin: string;
  /** Opens an income source's page on a tax year. */
  onOpenSource: (source: TaxSource, yearParam: string) => void;
  /** Opens the Pay tab, where the salary is saved (decision 4). */
  onOpenPay: () => void;
  /** Opens the app's own Accounts, where a rental property's share is set. */
  onOpenAccounts: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * Self Assessment (E12 S13, plan 9.10d): web's Self Assessment page for the same records, in web's
 * order and words. Off until switched on, with web's one button; then the tax year, the rates
 * sentence, the estimated bill marked "Unverified estimate" with the strip of three, "How the
 * estimate is worked out" with the payment dates, the income sources opening their pages, the
 * Making Tax Digital line, the records by source and the one notice at the foot. Every figure,
 * date and rule comes from the engine (`selectSelfAssessmentPage`); tax is never in a warning
 * colour. Offline it shows `Offline`: tax records are not kept on the phone (decision 5).
 */
export function SelfAssessment({
  onSignOut,
  marketingOrigin,
  onOpenSource,
  onOpenPay,
  onOpenAccounts,
  now = () => new Date(),
}: SelfAssessmentProps) {
  const shell = useContext(ShellContext);
  const offline = shell?.offline ?? false;
  // The year asked for on screen (web's `?year=` param): kept only while the page is open.
  const [chosenYear, setChosenYear] = useState<string | null>(null);
  // Held above the offline gate so an open sheet keeps what was typed when the connection drops.
  const [sheet, setSheet] = useState<RecordSheetState>(null);
  const [copying, setCopying] = useState(false);
  const figures = useFiguresInProgress();
  const [yearDelete, setYearDelete] = useState<YearDelete | null>(null);
  const data = useSelfAssessmentData(chosenYear, { online: !offline, now });
  const skeleton = useDelayedLoading(data.status === "loading");
  const screenRef = useRef<ScreenHandle>(null);
  const showMessages = useCallback(() => screenRef.current?.scrollToTop(), []);
  const inUse = sheet !== null || copying || figures.inUse || yearDelete !== null;
  if (offline && !inUse) {
    return (
      <Offline
        onRetry={shell?.retry ?? (() => undefined)}
        onSignOut={shell?.signOut ?? onSignOut}
      />
    );
  }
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
  return (
    <Screen edges={EDGES} column="wide" testID="self-assessment" ref={screenRef}>
      {/* The title is the header's page title. */}
      <Text color="secondary">{PAGE.description}</Text>
      <Body
        data={data}
        skeleton={skeleton}
        offline={offline}
        sheet={sheet}
        onSheetChange={setSheet}
        copying={copying}
        onCopyingChange={setCopying}
        figures={figures}
        yearDelete={yearDelete}
        onYearDeleteChange={setYearDelete}
        onChooseYear={setChosenYear}
        onOpenSource={onOpenSource}
        onOpenPay={onOpenPay}
        onOpenAccounts={onOpenAccounts}
        onMessage={showMessages}
      />
    </Screen>
  );
}

interface YearDelete {
  taxYear: string;
  error: string | null;
}

interface PageControls {
  copying: boolean;
  onCopyingChange: (copying: boolean) => void;
  figures: FiguresInProgress;
  yearDelete: YearDelete | null;
  onYearDeleteChange: (next: YearDelete | null) => void;
  onChooseYear: (year: string) => void;
  onOpenSource: SelfAssessmentProps["onOpenSource"];
  onOpenPay: () => void;
  onOpenAccounts: () => void;
}

function Body({
  data,
  skeleton,
  offline,
  sheet,
  onSheetChange,
  onMessage,
  ...rest
}: {
  data: Exclude<SelfAssessmentDataState, { status: "notSetUp" }>;
  skeleton: boolean;
  offline: boolean;
  sheet: RecordSheetState;
  onSheetChange: (sheet: RecordSheetState) => void;
  onMessage: () => void;
} & PageControls) {
  if (data.status === "error") {
    // Never the empty state or £0 for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={PAGE.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="self-assessment-error"
        retryTestID="self-assessment-retry"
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
        loadingLabel={PAGE.loading}
        testID="self-assessment-hero-loading"
      />
    ) : null;
  }
  if (data.status === "off") {
    return <SelfAssessmentOff profile={data.profile} />;
  }
  return (
    <Ready
      data={data}
      offline={offline}
      sheet={sheet}
      onSheetChange={onSheetChange}
      onMessage={onMessage}
      {...rest}
    />
  );
}

/**
 * Web's `SelfAssessmentOff`: one empty state and one button, no figures. Turning it on is the same
 * profile change as the Settings switch (`sectionSwitchUpdate`), so the page shows at once.
 */
export function SelfAssessmentOff({ profile }: { profile: AppProfile }) {
  const save = useSaveProfile();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turnOn = async () => {
    setSaving(true);
    setError(null);
    const result = await save(sectionSwitchUpdate(profile, { tax: true }));
    setSaving(false);
    // Kept on the phone (Flump could not be reached) shows the page at once too, and is sent later.
    if (result !== "saved" && result !== "kept") {
      setError(OFF.failed);
    }
  };
  return (
    <>
      <EmptyState
        title={OFF.title}
        description={OFF.description}
        actions={[
          {
            label: OFF.turnOn,
            onPress: () => void (saving ? undefined : turnOn()),
            testID: "self-assessment-turn-on",
          },
        ]}
        testID="self-assessment-off"
      />
      {error ? <InlineAlert message={error} testID="self-assessment-turn-on-error" /> : null}
    </>
  );
}

type ReadyData = Extract<SelfAssessmentDataState, { status: "ready" }>;

/** The first-visit intro Self Assessment shows. */
const TAX_INTRO = ["tax"] as const;

/** The record sheet: adding (with its one idempotency key) or editing a record by id. */
export type RecordSheetState =
  | {
      mode: "add";
      source: TaxSource;
      type: "income" | "expense";
      requestKey: string;
      /** A payment into the person's own pension, which has its own form. */
      pensionPayment?: true;
      after?: Pick<TaxRecordValues, "name" | "date" | "frequency">;
    }
  | { mode: "edit"; id: string }
  | null;

/** "Saved", with a count so the same words are read again. */
interface ToastState {
  message: string;
  tone: ToastTone | undefined;
  count: number;
}

/** The first day of a tax year ("2026/27" is 6 April 2026), where new records start (web's). */
const firstDayOf = (taxYear: string) => `${taxYear.split("/")[0]}-04-06`;

const SOURCE_TILE = {
  "self-employed": "monitor",
  rental: "house",
  savings: "piggy-bank",
  paye: "briefcase",
  pension: "landmark",
} as const;

function Ready({
  data,
  offline,
  sheet,
  onSheetChange: setSheet,
  copying,
  onCopyingChange: setCopying,
  figures,
  yearDelete,
  onYearDeleteChange,
  onChooseYear,
  onOpenSource,
  onOpenPay,
  onOpenAccounts,
  onMessage,
}: {
  data: ReadyData;
  offline: boolean;
  sheet: RecordSheetState;
  onSheetChange: (sheet: RecordSheetState) => void;
  onMessage: () => void;
} & PageControls) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  const { page, records, accounts, facts, rates, scottish, mtdPosition } = data;
  const { taxYear, headline, result } = page;
  const [savingPayments, setSavingPayments] = useState<boolean | null>(null);
  const taxPot = useTaxPot(data, offline, savingPayments);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<ReceiptNotice | null>(null);
  const toasts = useRef(0);
  useReceiptNoticeShown(receiptNotice, onMessage);
  const openAdd = (source: TaxSource, type: "income" | "expense") =>
    setSheet({ mode: "add", source, type, requestKey: Crypto.randomUUID() });
  const openAddPensionPayment = () =>
    setSheet({
      mode: "add",
      source: "savings",
      type: "expense",
      pensionPayment: true,
      requestKey: Crypto.randomUUID(),
    });
  const intro = useSectionIntroProfile();
  const showToast = (message: string, tone?: ToastTone) => {
    toasts.current += 1;
    setToast({ message, tone, count: toasts.current });
  };

  const missingFact = addableEstimateFact(page.missing);
  const refusalNotice = page.refusalNotice;
  const unknownPrompt =
    refusalNotice ?? (missingFact ? ESTIMATE_MISSING_PROMPT[missingFact].prompt : undefined);
  const unknown = result === undefined && unknownPrompt !== undefined;
  const unknownAction =
    refusalNotice || !missingFact
      ? undefined
      : {
          label: ESTIMATE_MISSING_PROMPT[missingFact].actionLabel,
          onPress:
            missingFact === "annualSalary" ? onOpenPay : () => openAdd("self-employed", "income"),
          testID: "self-assessment-hero-action",
        };
  const hasNonPayeIncome = result !== undefined || missingFact !== null;
  // "Add an expense" starts on the source of the year's first income outside PAYE (web's).
  const expenseSource: TaxSource =
    records.find(
      (r) => r.source !== "paye" && r.type === "income" && isRecordActiveInTaxYear(r, taxYear),
    )?.source ?? "self-employed";
  const addMenu = (
    <AddMenu
      onAdd={openAdd}
      onAddPensionPayment={openAddPensionPayment}
      onCopy={() => setCopying(true)}
      testID="self-assessment-add"
    />
  );

  let summary: ReactNode;
  if (records.length === 0) {
    summary = (
      <>
        <EmptyState
          title={EMPTY.title}
          description={EMPTY.description}
          testID="self-assessment-empty"
        />
        {addMenu}
      </>
    );
  } else {
    const allowance = allowanceLine(headline.allowances);
    summary = (
      <>
        <HeroFigure
          label={HERO.label}
          value={headline.hasIncome ? headline.bill : null}
          estimateLabel={HERO.estimateLabel}
          caption={headline.hasIncome ? (allowance ?? HERO.subline) : null}
          emptyPrompt={unknown ? unknownPrompt : HERO.emptyPrompt}
          emptyAction={unknown ? unknownAction : undefined}
          testID="self-assessment-hero"
        />
        {!unknown && !page.hasRecordsInYear ? addMenu : null}
        {headline.hasIncome ? (
          <KpiStrip
            items={[
              {
                key: "income",
                label: STRIP.income,
                value: headline.income,
                caption: STRIP.incomeCaption,
              },
              {
                key: "after-expenses",
                label: STRIP.afterExpenses,
                value: headline.incomeAfterExpenses,
                notSetLabel: STRIP.noExpenses,
                caption: headline.costs > 0 ? STRIP.afterExpensesCaption : null,
                emptyAction: {
                  label: STRIP.addExpense,
                  onPress: () => openAdd(expenseSource, "expense"),
                  testID: "self-assessment-add-expense",
                },
              },
              {
                key: "bill-due",
                label: STRIP.billDue,
                value: null,
                // Web's short date; a date it cannot read is web's placeholder, never "NaN".
                text: formatDate(headline.billDue),
                caption: headline.paymentsOnAccountDue
                  ? STRIP.billDueWithPayment
                  : STRIP.billDuePaid,
              },
            ]}
            testID="self-assessment-strip"
          />
        ) : null}
      </>
    );
  }

  const share = estimateShareNotice(page, taxPot);
  const shareLink = share ? rentalShareWords(share.notice).link : null;
  // The records to link are the named year's when the notice is about another year's bill.
  const shareYear = share?.years.at(0) ?? taxYear;

  return (
    <>
      {/* The section's first-visit intro (web's); its action adds a first record. */}
      {intro.ready ? (
        <SectionIntro
          sections={TAX_INTRO}
          enabledPages={intro.enabledPages}
          introsSeen={intro.introsSeen}
          onSeen={intro.onSeen}
          onAction={() => openAdd("self-employed", "income")}
        />
      ) : null}
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          tone={toast.tone}
          onInPage={onMessage}
          testID="self-assessment-toast"
        />
      ) : null}
      {yearDelete?.error ? (
        <InlineAlert
          message={
            yearDelete.taxYear === taxYear
              ? yearDelete.error
              : `${yearDelete.taxYear}: ${yearDelete.error}`
          }
          testID="self-assessment-delete-year-error"
        />
      ) : null}
      {receiptNotice ? (
        <InlineAlert
          haptic={false}
          tone={receiptNotice.tone}
          message={receiptNotice.message}
          // Said by `useReceiptNoticeShown` on both platforms, after the saved toast, so once.
          announce={false}
          testID="self-assessment-receipt-notice"
        />
      ) : null}
      <OptionList
        label={PAGE.taxYear}
        options={page.years.map((year) => ({ value: year, label: year }))}
        value={taxYear}
        variant="segmented"
        onChange={(year) => {
          figures.setAddError(null);
          if (yearDelete?.error) {
            onYearDeleteChange(null);
          }
          onChooseYear(year);
        }}
        testID="self-assessment-year"
      />
      {/* One quiet notice per surface: a refused year shows only its refusal line. */}
      {refusalNotice ? null : <TaxRatesStatusBanner rates={ratesContextForYear(taxYear, rates)} />}
      {summary}
      {/* Opens in a sheet, as web's dialog, so the page's first view keeps to the bill and its
          sources (owner request, 16 Dec 2026). */}
      {hasNonPayeIncome ? (
        <WorkingsSheet
          taxYear={taxYear}
          workings={page.workings}
          shareLines={page.shareLines}
          savedSalary={facts.annualSalary ?? null}
          payments={page.payments}
          onEditSalary={onOpenPay}
          testID="self-assessment-workings"
        />
      ) : null}
      {taxPot ? (
        <TaxPotSection
          pot={taxPot}
          currentTaxYear={rates.ratesYear}
          onSavingPayments={setSavingPayments}
        />
      ) : null}
      {page.sources.length > 0 ? (
        <View style={styles.section} testID="self-assessment-sources">
          <SectionHeader title={SOURCES.title} description={SOURCES.description} />
          {page.sources.map((row) => (
            <SourceRow
              key={row.source}
              row={row}
              onPress={() => onOpenSource(row.source, taxYearToParam(taxYear))}
            />
          ))}
          {page.hasRecordsInYear ? addMenu : null}
        </View>
      ) : page.hasRecordsInYear ? (
        // A year with pension payments and no income yet.
        addMenu
      ) : null}
      {page.pension ? (
        <PensionPaymentsCard
          payments={page.pension}
          onAdd={openAddPensionPayment}
          testID="self-assessment-pension"
        />
      ) : null}
      <MtdNotice
        copy={mtdNoticeCopy(mtdPosition)}
        onOpenLink={(href) => void Linking.openURL(href)}
      />
      <FiguresToCheck
        accounts={accounts}
        records={records}
        taxYear={taxYear}
        offline={offline}
        onDone={showToast}
        progress={figures}
        testID="self-assessment-figures"
      />
      <HistoryBars bars={page.incomeBars} of="taxYears" testID="self-assessment-income-by-year" />
      {page.hasRecordsInYear || page.otherDateRecords.length > 0 ? (
        <CollapsibleDrawer
          label={RECORDS.drawer}
          openLabel={RECORDS.drawer}
          testID="self-assessment-records"
        >
          {page.recordSources.map((source) => {
            const groupRecords = records.filter(
              (r) => recordGroup(r) === source && isRecordActiveInTaxYear(r, taxYear),
            );
            return (
              <View key={source} style={styles.group} testID={`self-assessment-records-${source}`}>
                {/* Web's group heading: the source's seal, its name and what it holds. */}
                <View style={styles.groupHeader}>
                  <IconTile
                    name={SOURCE_TILE[source]}
                    size={32}
                    tone="violet"
                    growWithText={!largeText}
                    testID={`self-assessment-records-${source}-tile`}
                  />
                  <View style={styles.groupTitles}>
                    <Text accessibilityRole="header" textStyle="heading.sm">
                      {RECORD_GROUP_LABEL[source]}
                    </Text>
                    <Text
                      textStyle="body.sm"
                      color="secondary"
                      tabular
                      testID={`self-assessment-records-${source}-counts`}
                    >
                      {recordTypeCounts(groupRecords)}
                    </Text>
                  </View>
                </View>
                <TaxRecordList
                  records={groupRecords}
                  onOpen={(id) => setSheet({ mode: "edit", id })}
                  testID={`self-assessment-records-${source}-list`}
                />
              </View>
            );
          })}
          {page.otherDateRecords.length > 0 ? (
            <View style={styles.group} testID="self-assessment-records-other">
              <Text accessibilityRole="header" textStyle="heading.sm">
                {otherDatesHeading(page.otherDateRecords.length)}
              </Text>
              <TaxRecordList
                records={page.otherDateRecords}
                onOpen={(id) => setSheet({ mode: "edit", id })}
                testID="self-assessment-records-other-list"
              />
            </View>
          ) : null}
          <DeleteYear
            key={taxYear}
            ids={records
              .filter((r) => getTaxYearForRecordDate(r.date) === taxYear)
              .map((r) => r.id)}
            taxYear={taxYear}
            offline={offline}
            running={yearDelete !== null && yearDelete.error === null ? yearDelete.taxYear : null}
            onStart={() => onYearDeleteChange({ taxYear, error: null })}
            onDone={(message) => {
              onYearDeleteChange(null);
              showToast(message);
            }}
            onFailed={(error) => {
              onYearDeleteChange({ taxYear, error });
              onMessage();
            }}
          />
        </CollapsibleDrawer>
      ) : null}
      {records.length > 0 && page.comparisonYears.length > 1 ? (
        <CollapsibleDrawer
          label={YEAR_BY_YEAR.title}
          openLabel={YEAR_BY_YEAR.title}
          testID="self-assessment-year-by-year"
        >
          <YearByYear
            years={page.comparisonYears}
            selectedYear={taxYear}
            results={page.estimates.results}
            refusedYears={page.estimates.refused}
            salaryKnown={facts.annualSalary != null}
            onAddSalary={onOpenPay}
          />
        </CollapsibleDrawer>
      ) : null}
      {/* The page's one notice, at its foot, under everything it covers, only with an estimate: the
          shown year's, or another year's in the tax pot. */}
      {result !== undefined || (taxPot?.monthly ?? null) !== null ? (
        <>
          <ProjectionNotice
            lead={noticeLead(scottish, share?.notice ?? null, share?.years)}
            testID="self-assessment-notice"
          />
          {shareLink ? (
            <Button
              label={shareLink}
              variant="link"
              size="sm"
              accessibilityRole="link"
              testID="self-assessment-share-accounts"
              onPress={onOpenAccounts}
            />
          ) : share ? (
            <Button
              label={sourceRecordsFor(SOURCE_LABEL.rental, shareYear)}
              variant="link"
              size="sm"
              accessibilityRole="link"
              testID="self-assessment-share-records"
              onPress={() => onOpenSource("rental", taxYearToParam(shareYear))}
            />
          ) : null}
        </>
      ) : null}
      <RecordSheet
        sheet={sheet}
        records={records}
        accounts={accounts}
        taxYear={taxYear}
        offline={offline}
        onClose={() => setSheet(null)}
        onNext={setSheet}
        onDone={(message, notice, tone) => {
          setSheet(null);
          setReceiptNotice(notice ?? null);
          showToast(message, tone);
        }}
      />
      <CopyYearSheet
        open={copying}
        records={records}
        years={page.years}
        currentTaxYear={rates.ratesYear}
        taxYear={taxYear}
        offline={offline}
        onClose={() => setCopying(false)}
        onDone={(message) => {
          setCopying(false);
          showToast(message);
        }}
      />
    </>
  );
}

/**
 * Deletes the records dated in the year, asking first. Records that started earlier and repeat into
 * it are kept. Shown only with some to delete.
 */
function DeleteYear({
  ids,
  taxYear,
  offline,
  running,
  onStart,
  onDone,
  onFailed,
}: {
  ids: ReadonlyArray<string>;
  taxYear: string;
  offline: boolean;
  running: string | null;
  onStart: () => void;
  onDone: (message: string) => void;
  onFailed: (message: string) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writes = useTaxRecordWrites();
  const [asking, setAsking] = useState(false);
  const remove = async () => {
    setAsking(false);
    onStart();
    const { result, done } = await writes.removeAll(ids);
    if (result === "saved") {
      onDone(recordsDeleted(taxYear));
    } else {
      onFailed(done > 0 ? deletedPart(done, ids.length) : DELETE_TAX_YEAR.failed);
    }
  };
  if (ids.length === 0) {
    return null;
  }
  return (
    <View style={styles.section}>
      <Button
        label={deleteAllRecordsFor(taxYear)}
        variant="dangerSubtle"
        size="sm"
        pending={running === taxYear}
        disabled={offline || (running !== null && running !== taxYear)}
        style={styles.menuButton}
        testID="self-assessment-delete-year"
        onPress={() => setAsking(true)}
      />
      <ConfirmDialog
        visible={asking}
        title={deleteTaxYearTitle(ids.length, taxYear)}
        message={deleteTaxYearMessage(ids.length, taxYear)}
        confirmLabel={DELETE_TAX_YEAR.confirm}
        onConfirm={() => void remove()}
        onCancel={() => setAsking(false)}
      />
    </View>
  );
}

const TAX_POT_ROWS = [{ row: PROFILE_ROW, fields: TAX_POT_FIELDS }];

/**
 * The tax pot's figures (rollout flag `taxPot`, UK only): every bill still to come from the page's
 * own estimates, whichever year is shown. Null while the area is off or not known. A choice still
 * being saved (`savingPayments`) shows its figures at once.
 */
function useTaxPot(
  { page, accounts, facts, rates, today }: ReadyData,
  offline: boolean,
  savingPayments: boolean | null,
) {
  const paymentsOnAccount = savingPayments ?? facts.taxPotPaymentsOnAccount ?? false;
  const on = useFeatures({ enabled: !offline })?.includes("taxPot") ?? false;
  return useMemo(
    () =>
      on
        ? selectTaxPot({
            years: page.recordYears,
            estimates: page.estimates,
            currentTaxYear: rates.ratesYear,
            today,
            accounts,
            accountId: facts.taxPotAccountId,
            paymentsOnAccount,
          })
        : null,
    [
      on,
      page.recordYears,
      page.estimates,
      rates.ratesYear,
      today,
      accounts,
      facts.taxPotAccountId,
      paymentsOnAccount,
    ],
  );
}

/** Web's tax pot card, in web's place, saving on the profile. */
function TaxPotSection({
  pot,
  currentTaxYear,
  onSavingPayments,
}: {
  pot: TaxPot;
  currentTaxYear: string;
  onSavingPayments: (paymentsOnAccount: boolean | null) => void;
}) {
  const save = useSaveProfile();
  const notSent = useNotSentNote(TAX_POT_ROWS);
  return (
    <TaxPotCard
      pot={pot}
      currentTaxYear={currentTaxYear}
      notSent={notSent}
      onSave={(taxPotAccountId) => save({ taxPotAccountId })}
      onSaveCovers={async (taxPotPaymentsOnAccount) => {
        onSavingPayments(taxPotPaymentsOnAccount);
        const result = await save({ taxPotPaymentsOnAccount });
        onSavingPayments(null);
        return result;
      }}
    />
  );
}

/**
 * One income source in "Income sources": web's row, opening the source's page on the year. From
 * 150% text the total goes under the name, so the name never shares its line with the figure and
 * splits mid-word ("Self-employ / ed", S13 device check at 200% on 320 points), as AccountRow.
 */
function SourceRow({ row, onPress }: { row: SelfAssessmentSourceRow; onPress: () => void }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const label = SOURCE_LABEL[row.source];
  const meta = recordCount(row.count);
  const spoken = row.showTotal
    ? `${label}, ${meta}, ${spokenPounds(row.net)} ${SOURCES.amountCaption}`
    : `${label}, ${meta}`;
  const total = row.showTotal ? (
    <View style={stacked ? null : styles.sourceTotal}>
      <Text tabular testID={`self-assessment-source-${row.source}-net`}>
        {formatWholePounds(row.net)}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {SOURCES.amountCaption}
      </Text>
    </View>
  ) : null;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={spoken}
      style={({ pressed }) => [
        styles.sourceRow,
        stacked ? styles.sourceRowStacked : null,
        pressed ? styles.pressed : null,
      ]}
      testID={`self-assessment-source-${row.source}`}
      onPress={onPress}
    >
      <IconTile name={SOURCE_TILE[row.source]} tone="violet" growWithText={!stacked} />
      <View style={styles.sourceText} testID={`self-assessment-source-${row.source}-words`}>
        <Text wholeWords>{label}</Text>
        <Text textStyle="body.sm" color="secondary" tabular>
          {meta}
        </Text>
        {stacked ? total : null}
      </View>
      {stacked ? null : total}
      <Icon name="chevron-right" size="sm" />
    </Pressable>
  );
}

/**
 * Web's "Add income or expense" menu: its button opens the same items in place.
 */
function AddMenu({
  onAdd,
  onAddPensionPayment,
  onCopy,
  testID,
}: {
  onAdd: (source: TaxSource, type: "income" | "expense") => void;
  onAddPensionPayment: () => void;
  onCopy: () => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState(false);
  const items: ReadonlyArray<{
    key: string;
    label: string;
    source: TaxSource;
    type: "income" | "expense";
  }> = [
    { key: "self-employed", label: ADD_MENU.selfEmployed, source: "self-employed", type: "income" },
    { key: "rental", label: ADD_MENU.rental, source: "rental", type: "income" },
    { key: "savings", label: ADD_MENU.savings, source: "savings", type: "income" },
    { key: "paye", label: ADD_MENU.payeExtra, source: "paye", type: "income" },
    { key: "expense", label: ADD_MENU.expense, source: "self-employed", type: "expense" },
  ];
  return (
    <View style={styles.menu} testID={testID}>
      <Button
        label={ADD_MENU.label}
        icon="plus"
        variant="outline"
        accessibilityState={{ expanded: open }}
        style={styles.menuButton}
        testID={`${testID}-button`}
        onPress={() => setOpen((o) => !o)}
      />
      {open ? (
        <View style={styles.menuItems}>
          {items.map((item) => (
            <Button
              key={item.key}
              label={item.label}
              variant="outline"
              size="sm"
              testID={`${testID}-${item.key}`}
              onPress={() => {
                setOpen(false);
                onAdd(item.source, item.type);
              }}
            />
          ))}
          <Button
            label={ADD_MENU.pension}
            variant="outline"
            size="sm"
            testID={`${testID}-pension`}
            onPress={() => {
              setOpen(false);
              onAddPensionPayment();
            }}
          />
          <Button
            label={ADD_MENU.copyFromLastYear}
            variant="outline"
            size="sm"
            testID={`${testID}-copy`}
            onPress={() => {
              setOpen(false);
              onCopy();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * "How the estimate is worked out" as a button that opens a sheet, as web's dialog: the saved
 * salary, the workings and the payment dates, one column (a sheet is narrower than a wide page).
 * Editing pay closes the sheet first, so the Pay tab opens on top of the page, not under a sheet.
 */
function WorkingsSheet({
  taxYear,
  workings,
  shareLines,
  savedSalary,
  payments,
  onEditSalary,
  testID,
}: {
  taxYear: string;
  workings: ComponentProps<typeof TaxWorkings>["workings"];
  shareLines: ComponentProps<typeof TaxWorkings>["shareLines"];
  savedSalary: number | null;
  payments: ComponentProps<typeof PaymentDates>["plans"] | null;
  onEditSalary: () => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const animationType = useSheetAnimation();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.workingsTrigger}>
      <Button
        label={WORKINGS.title}
        variant="outline"
        size="sm"
        testID={`${testID}-open`}
        onPress={() => setOpen(true)}
      />
      <SheetModal
        visible={open}
        animationType={animationType}
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <Screen testID={`${testID}-sheet`} sheet>
          <View style={styles.workingsSheet}>
            <Text accessibilityRole="header" textStyle="heading.md">
              {WORKINGS.title}
            </Text>
            <TaxWorkings
              taxYear={taxYear}
              workings={workings}
              shareLines={shareLines}
              savedSalary={savedSalary}
              onEditSalary={() => {
                setOpen(false);
                onEditSalary();
              }}
            />
            {payments ? <PaymentDates plans={payments} taxYear={taxYear} /> : null}
            <Button
              label={WORKINGS.close}
              variant="ghost"
              flush="wide"
              testID={`${testID}-close`}
              onPress={() => setOpen(false)}
            />
          </View>
        </Screen>
      </SheetModal>
    </View>
  );
}

/** A saved record as the form starts from it. */
const draftFrom = (record: AppTaxRecord): TaxRecordDraft => ({
  name: record.name,
  source: record.source,
  type: record.type,
  category: record.category,
  amount: record.amount,
  date: record.date,
  frequency: record.frequency,
  endDate: record.endDate ?? "",
  notes: record.notes ?? "",
  accountId: record.accountId ?? null,
});

/**
 * The record form in a native sheet, with the delete confirmation, shared by the list page and
 * the source pages (web's `useTaxRecordEditor`). An add keeps one idempotency key while the same
 * record is tried again. An edit starts from the cached record and, keyed on its version, starts
 * again from the fresh one after a 412 (the conflict words stay).
 */
export function RecordSheet({
  sheet,
  records,
  accounts,
  taxYear,
  offline = false,
  onClose,
  onNext,
  onDone,
}: {
  sheet: RecordSheetState;
  records: ReadonlyArray<AppTaxRecord>;
  accounts: ReadyData["accounts"];
  taxYear: string;
  /** The connection dropped while open: typed values stay and writes wait for reconnection. */
  offline?: boolean;
  onClose: () => void;
  onNext: (sheet: RecordSheetState) => void;
  /** The write ended: the toast's words, and why the receipt alone did not save, if it did not. */
  onDone: (message: string, receiptNotice?: ReceiptNotice | null, tone?: ToastTone) => void;
}) {
  const writes = useTaxRecordWrites();
  const receiptPick = useReceiptPick();
  const readingOn = receiptReadingFlagOn(useFeatures({ enabled: !offline }));
  const readingClient = useReceiptReadingClient();
  const animationType = useSheetAnimation();
  const [saving, setSaving] = useState(false);
  // The error and the delete confirmation belong to one sheet: a new sheet starts with neither,
  // and a fresh version of the same record keeps the conflict words.
  const [errorFor, setErrorFor] = useState<{ sheet: string; message: string } | null>(null);
  const [confirmingFor, setConfirmingFor] = useState<string | null>(null);
  const sheetScroll = useRef<ScreenHandle>(null);
  const record = sheet?.mode === "edit" ? records.find((r) => r.id === sheet.id) : undefined;
  const latestKey = !sheet
    ? ""
    : sheet.mode === "add"
      ? `add-${sheet.requestKey}`
      : `${sheet.id}-${record?.updatedAt ?? ""}`;
  // A new key starts the form again from the latest record. Not during a save: the form holds the
  // receipt file being sent, and lets go of it when it closes.
  const [heldKey, setHeldKey] = useState(latestKey);
  if (!saving && heldKey !== latestKey) {
    setHeldKey(latestKey);
  }
  const sheetKey = saving ? heldKey : latestKey;
  const sheetId = !sheet ? "" : sheet.mode === "add" ? sheet.requestKey : sheet.id;
  const error = errorFor?.sheet === sheetId ? errorFor.message : null;
  const setError = (message: string | null) =>
    setErrorFor(message === null ? null : { sheet: sheetId, message });
  // The record went from the list while its sheet was open and no write of ours was running: a
  // 412's fresh read (or any later one) found it deleted elsewhere. The sheet closes and says so.
  const deletedElsewhere = sheet?.mode === "edit" && record === undefined && !saving;
  useEffect(() => {
    if (deletedElsewhere) {
      onDone(RECORD_FORM.deletedElsewhere, null, "notice");
    }
  }, [deletedElsewhere, onDone]);
  const confirming = confirmingFor === sheetId;
  const setConfirming = (on: boolean) => setConfirmingFor(on ? sheetId : null);

  const finish = (
    result: TaxRecordSaved["result"],
    failed: string,
    message: string,
    receiptNotice: ReceiptNotice | null = null,
  ) => {
    setSaving(false);
    if (result === "saved") {
      onDone(message, receiptNotice);
      return;
    }
    setError(result === "conflict" ? RECORD_FORM.conflict : failed);
    sheetScroll.current?.scrollToTop();
  };

  /**
   * Web's save: the record first, then its new receipt. A receipt that fails leaves the record
   * saved: the sheet closes and the page says why (a Plus refusal is a note, not an error).
   */
  const finishWithReceipt = async (
    saved: TaxRecordSaved,
    receipt: ReceiptChange,
    failed: string,
    next: RecordSheetState = null,
  ) => {
    const startNext = () => {
      setSaving(false);
      onNext(next);
      sheetScroll.current?.scrollToTop();
    };
    if (saved.result !== "saved" || !saved.id || receipt.kind !== "upload") {
      if (saved.result === "saved" && next) {
        startNext();
      } else {
        finish(saved.result, failed, RECORD_FORM.saved);
      }
      return;
    }
    const uploaded: ReceiptUploadResult = await writes.uploadReceipt(saved.id, receipt.file);
    if (uploaded.kind === "saved" && next) {
      startNext();
      return;
    }
    finish(
      "saved",
      failed,
      RECORD_FORM.saved,
      uploaded.kind === "saved"
        ? null
        : { tone: uploaded.kind === "note" ? "info" : "danger", message: uploaded.message },
    );
  };

  const save = async (values: TaxRecordValues, receipt: ReceiptChange, another = false) => {
    if (!sheet || saving || offline) {
      return;
    }
    setSaving(true);
    setError(null);
    if (sheet.mode === "add") {
      await finishWithReceipt(
        await writes.add(values, sheet.requestKey),
        receipt,
        RECORD_FORM.addFailed,
        another
          ? {
              mode: "add",
              source: values.source,
              type: values.type,
              requestKey: Crypto.randomUUID(),
              after: { name: values.name, date: values.date, frequency: values.frequency },
            }
          : null,
      );
      return;
    }
    const saved = await writes.update(sheet.id, values, { clearReceipt: receipt.kind === "clear" });
    await finishWithReceipt(saved, receipt, RECORD_FORM.saveFailed);
  };

  const remove = async () => {
    setConfirming(false);
    if (sheet?.mode !== "edit" || offline) {
      return;
    }
    setSaving(true);
    setError(null);
    finish(await writes.remove(sheet.id), RECORD_FORM.deleteFailed, RECORD_FORM.deleted);
  };

  const initial: TaxRecordDraft | null = !sheet
    ? null
    : sheet.mode === "add"
      ? {
          name: sheet.pensionPayment ? PENSION_PAYMENT_FORM.defaultName : "",
          source: sheet.source,
          type: sheet.type,
          category: sheet.pensionPayment ? PERSONAL_PENSION_CATEGORY : "",
          amount: null,
          date: sheet.after?.date ?? firstDayOf(taxYear),
          frequency: sheet.after?.frequency ?? "monthly",
          endDate: "",
          notes: "",
          accountId: null,
        }
      : record
        ? draftFrom(record)
        : null;
  return (
    <SheetModal
      visible={sheet !== null && initial !== null}
      animationType={animationType}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : onClose}
      form={sheetKey}
    >
      {sheet && initial ? (
        <Screen testID="tax-record-sheet" keyboardAware sheet ref={sheetScroll}>
          {isPersonalPensionRecord(initial) ? (
            <PensionPaymentForm
              key={sheetKey}
              mode={sheet.mode}
              initial={initial}
              accounts={accounts}
              saving={saving}
              error={error}
              offline={offline}
              onSave={(values) => void save(values, { kind: "keep" })}
              onTry={() => setError(null)}
              onInvalid={() => sheetScroll.current?.scrollToTop()}
              onCancel={onClose}
              onDelete={() => setConfirming(true)}
            />
          ) : (
            <ReceiptViewerSheet key={sheetKey}>
              {(view) => (
                <TaxRecordForm
                  mode={sheet.mode}
                  initial={withCategory(initial)}
                  accounts={accounts}
                  addedName={sheet.mode === "add" ? sheet.after?.name : null}
                  savedReceipt={
                    record?.hasReceipt
                      ? {
                          name: receiptName(record.receiptFilename, record.receiptMimeType),
                          mimeType: record.receiptMimeType ?? null,
                        }
                      : null
                  }
                  {...receiptPick}
                  receiptReading={readingOn ? readingClient : null}
                  onViewReceipt={
                    view && record
                      ? () =>
                          view({
                            path: taxReceiptPath(record.id),
                            recordName: record.name,
                            filename: receiptName(record.receiptFilename, record.receiptMimeType),
                            mimeType: record.receiptMimeType ?? null,
                          })
                      : undefined
                  }
                  saving={saving}
                  error={error}
                  offline={offline}
                  onSave={(values, receipt) => void save(values, receipt)}
                  onSaveAndAddAnother={(values, receipt) => void save(values, receipt, true)}
                  onTry={() => setError(null)}
                  onInvalid={() => sheetScroll.current?.scrollToTop()}
                  onCancel={onClose}
                  onDelete={() => setConfirming(true)}
                />
              )}
            </ReceiptViewerSheet>
          )}
          {record ? (
            <ConfirmDialog
              visible={confirming}
              title={deleteTitle(record.name)}
              message={RECORD_FORM.deleteMessage}
              confirmLabel={RECORD_FORM.deleteRecord}
              onConfirm={() => void remove()}
              onCancel={() => setConfirming(false)}
            />
          ) : null}
        </Screen>
      ) : null}
    </SheetModal>
  );
}

/** A new record starts on its source's first category (web's `emptyTaxRecordDraft`). */
function withCategory(draft: TaxRecordDraft): TaxRecordDraft {
  if (draft.category !== "") {
    return draft;
  }
  const first = getCategoriesForSource(draft.source, draft.type).find(
    (c) => c.id !== "paye_salary",
  );
  return { ...draft, category: first?.id ?? "" };
}
