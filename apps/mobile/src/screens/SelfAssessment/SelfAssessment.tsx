import {
  ADD_MENU,
  addableEstimateFact,
  allowanceLine,
  deleteTitle,
  EMPTY,
  ESTIMATE_MISSING_PROMPT,
  HERO,
  mtdNoticeCopy,
  noticeLead,
  OFF,
  otherDatesHeading,
  PAGE,
  RECEIPT,
  RECORD_FORM,
  RECORDS,
  recordCount,
  recordTypeCounts,
  RENTAL_SHARE_NOTICE,
  SOURCE_LABEL,
  SOURCES,
  STRIP,
  WEBSITE,
  WORKINGS,
} from "@flump/copy/selfAssessment";
import {
  getCategoriesForSource,
  getTaxYearForRecordDate,
  isRecordActiveInTaxYear,
  ratesContextForYear,
  taxYearToParam,
} from "@flump/finance-engine/self-assessment";
import type { SelfAssessmentSourceRow, TaxSource } from "@flump/finance-engine/self-assessment";
import { formatDate } from "@flump/format";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { AccessibilityInfo, Linking, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { Icon } from "../../components/Icon/Icon";
import { IconTile } from "../../components/IconTile/IconTile";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { formatWholePounds, spokenPounds } from "../../components/Money/Money";
import { MtdNotice } from "../../components/MtdNotice/MtdNotice";
import { OptionList } from "../../components/OptionList/OptionList";
import { PaymentDates } from "../../components/PaymentDates/PaymentDates";
import { Pressable } from "../../components/Pressable/Pressable";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SectionIntro } from "../../components/SectionIntro/SectionIntro";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { TaxReceiptViewer } from "../../components/TaxReceiptViewer/TaxReceiptViewer";
import type { TaxReceiptViewerState } from "../../components/TaxReceiptViewer/TaxReceiptViewer";
import { TaxRecordForm } from "../../components/TaxRecordForm/TaxRecordForm";
import type {
  ReceiptChange,
  ReceiptPick,
  TaxRecordDraft,
} from "../../components/TaxRecordForm/TaxRecordForm";
import { TaxRecordList } from "../../components/TaxRecordList/TaxRecordList";
import { TaxWorkings } from "../../components/TaxWorkings/TaxWorkings";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import type { ToastTone } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { useReceiptDevice } from "../../data/ApiProvider";
import { useFeatures } from "../../data/features";
import { useSaveProfile } from "../../data/profile";
import type { AppProfile } from "../../data/profile";
import type { ReceiptSource } from "../../data/receiptFiles";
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
import { useSelfAssessmentData } from "../../features/tax/useSelfAssessmentData";
import type { SelfAssessmentDataState } from "../../features/tax/useSelfAssessmentData";
import { sectionSwitchUpdate } from "../../navigation/pageSwitches";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./SelfAssessment.styles";

/** A pushed page from More: the header pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** Web's routes the Self Assessment pages link to, made into website links by the route. */
export interface SelfAssessmentLinks {
  /** A website page by its route (`shell.ts`'s Self Assessment routes). */
  website: (route: string) => WebLink;
  /** Web's list page on a tax year: "Year by year", "Figures to check", copy, delete a year. */
  yearRoute: (yearParam: string) => string;
  /** Web's income source page on a tax year, where the allowance comparison is. */
  sourceRoute: (source: TaxSource, yearParam: string) => string;
}

export interface SelfAssessmentProps {
  onSignOut: () => void;
  marketingOrigin: string;
  links: SelfAssessmentLinks;
  /** Opens an income source's page on a tax year. */
  onOpenSource: (source: TaxSource, yearParam: string) => void;
  /** Opens the Pay tab, where the salary is saved (decision 4). */
  onOpenPay: () => void;
  /** Opens the app's own Accounts, where a rental property's share is set. */
  onOpenAccounts: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

const open = (link: WebLink) => () => void Linking.openURL(link.url);

/** A website link that says truthfully where it goes. */
export function WebsiteLink({
  link,
  label,
  testID,
}: {
  link: WebLink;
  label: string;
  testID: string;
}) {
  return (
    <Button
      label={link.exact ? label : OPEN_FLUMP_WEBSITE}
      accessibilityLabel={websiteButtonName(link, label)}
      variant="link"
      size="sm"
      accessibilityRole="link"
      testID={testID}
      onPress={open(link)}
    />
  );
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
  links,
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
  const data = useSelfAssessmentData(chosenYear, { online: !offline, now });
  const skeleton = useDelayedLoading(data.status === "loading");
  const screenRef = useRef<ScreenHandle>(null);
  const showMessages = useCallback(() => screenRef.current?.scrollToTop(), []);
  if (offline && sheet === null) {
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
        links={links}
        onChooseYear={setChosenYear}
        onOpenSource={onOpenSource}
        onOpenPay={onOpenPay}
        onOpenAccounts={onOpenAccounts}
        onMessage={showMessages}
      />
    </Screen>
  );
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
  links: SelfAssessmentLinks;
  onChooseYear: (year: string) => void;
  onOpenSource: SelfAssessmentProps["onOpenSource"];
  onOpenPay: () => void;
  onOpenAccounts: () => void;
  onMessage: () => void;
}) {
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
  | { mode: "add"; source: TaxSource; type: "income" | "expense"; requestKey: string }
  | { mode: "edit"; id: string }
  | null;

/**
 * Why a saved record's receipt did not save, in web's words: an error, or Flump Plus's note. It
 * stays on the page (a toast would go before it is read) until the next save.
 */
export interface ReceiptNotice {
  tone: "danger" | "info";
  message: string;
}

/**
 * The notice shows after the sheet closes, at the top of a page that may be scrolled away: a screen
 * reader is told what it says, and the page scrolls up to it. Each save sets a new notice object,
 * so the same words are read again.
 */
export function useReceiptNoticeShown(notice: ReceiptNotice | null, show: () => void) {
  useEffect(() => {
    if (notice) {
      AccessibilityInfo.announceForAccessibility(notice.message);
      show();
    }
  }, [notice, show]);
}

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
} as const;

function Ready({
  data,
  offline,
  sheet,
  onSheetChange: setSheet,
  links,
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
  links: SelfAssessmentLinks;
  onChooseYear: (year: string) => void;
  onOpenSource: SelfAssessmentProps["onOpenSource"];
  onOpenPay: () => void;
  onOpenAccounts: () => void;
  onMessage: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { page, records, accounts, facts, rates, scottish, mtdPosition } = data;
  const { taxYear, headline, result } = page;
  const [toast, setToast] = useState<ToastState | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<ReceiptNotice | null>(null);
  const toasts = useRef(0);
  useEffect(() => {
    if (toast) {
      onMessage();
    }
  }, [toast, onMessage]);
  useReceiptNoticeShown(receiptNotice, onMessage);
  const openAdd = (source: TaxSource, type: "income" | "expense") =>
    setSheet({ mode: "add", source, type, requestKey: Crypto.randomUUID() });
  const intro = useSectionIntroProfile();
  const yearRoute = links.yearRoute(taxYearToParam(taxYear));
  const yearLink = links.website(yearRoute);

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
  const datedInYear = records.filter((r) => getTaxYearForRecordDate(r.date) === taxYear).length;
  const addMenu = <AddMenu onAdd={openAdd} copyLink={yearLink} testID="self-assessment-add" />;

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

  const shareNotice = page.shareNotice;
  const share = shareNotice ? RENTAL_SHARE_NOTICE[shareNotice] : null;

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
          testID="self-assessment-toast"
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
        onChange={onChooseYear}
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
      ) : null}
      <MtdNotice
        copy={mtdNoticeCopy(mtdPosition)}
        onOpenLink={(href) => void Linking.openURL(href)}
      />
      {page.hasRecordsInYear || page.otherDateRecords.length > 0 ? (
        <CollapsibleDrawer
          label={RECORDS.drawer}
          openLabel={RECORDS.drawer}
          testID="self-assessment-records"
        >
          {page.recordSources.map((source) => {
            const groupRecords = records.filter(
              (r) => r.source === source && isRecordActiveInTaxYear(r, taxYear),
            );
            return (
              <View key={source} style={styles.group} testID={`self-assessment-records-${source}`}>
                {/* Web's group heading: the source's seal, its name and what it holds. */}
                <View style={styles.groupHeader}>
                  <IconTile name={SOURCE_TILE[source]} size={32} tone="violet" />
                  <View style={styles.groupTitles}>
                    <Text accessibilityRole="header" textStyle="heading.sm">
                      {SOURCE_LABEL[source]}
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
        </CollapsibleDrawer>
      ) : null}
      {records.length > 0 ? (
        <View style={styles.links} testID="self-assessment-website">
          <Text textStyle="label.md" color="secondary">
            {WEBSITE.heading}
          </Text>
          {page.years.length > 1 ? (
            <WebsiteLink
              link={yearLink}
              label={WEBSITE.yearByYear}
              testID="self-assessment-year-by-year"
            />
          ) : null}
          <WebsiteLink
            link={yearLink}
            label={WEBSITE.figuresToCheck}
            testID="self-assessment-figures-to-check"
          />
          {datedInYear > 0 ? (
            <WebsiteLink
              link={yearLink}
              label={WEBSITE.deleteYear(taxYear)}
              testID="self-assessment-delete-year"
            />
          ) : null}
        </View>
      ) : null}
      {/* The page's one notice, at its foot, under everything it covers, only with an estimate. */}
      {result !== undefined ? (
        <>
          <ProjectionNotice
            lead={noticeLead(scottish, shareNotice)}
            testID="self-assessment-notice"
          />
          {share?.link ? (
            <Button
              label={share.link}
              variant="link"
              size="sm"
              accessibilityRole="link"
              testID="self-assessment-share-accounts"
              onPress={onOpenAccounts}
            />
          ) : shareNotice === "shares-differ" ? (
            <WebsiteLink
              link={yearLink}
              label={WEBSITE.linkRentalRecords}
              testID="self-assessment-share-link"
            />
          ) : null}
        </>
      ) : null}
      <RecordSheet
        sheet={sheet}
        records={records}
        accounts={accounts}
        taxYear={taxYear}
        yearLink={yearLink}
        offline={offline}
        onClose={() => setSheet(null)}
        onDone={(message, notice, tone) => {
          setSheet(null);
          setReceiptNotice(notice ?? null);
          toasts.current += 1;
          setToast({ message, tone, count: toasts.current });
        }}
      />
    </>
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
 * Web's "Add income or expense" menu: its button opens the same items in place. "Copy from last
 * year" is on the website.
 */
function AddMenu({
  onAdd,
  copyLink,
  testID,
}: {
  onAdd: (source: TaxSource, type: "income" | "expense") => void;
  copyLink: WebLink;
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
          <WebsiteLink
            link={copyLink}
            label={ADD_MENU.copyFromLastYearOnWebsite}
            testID={`${testID}-copy`}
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
  payments: ComponentProps<typeof PaymentDates>["payments"] | null;
  onEditSalary: () => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduceMotion = useReduceMotion();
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
        animationType={reduceMotion ? "none" : "slide"}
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
            {payments ? <PaymentDates payments={payments} /> : null}
            <Button
              label={WORKINGS.close}
              variant="ghost"
              testID={`${testID}-close`}
              onPress={() => setOpen(false)}
            />
          </View>
        </Screen>
      </SheetModal>
    </View>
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

type Accounts = ReadyData["accounts"];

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
  yearLink,
  offline = false,
  onClose,
  onDone,
}: {
  sheet: RecordSheetState;
  records: ReadonlyArray<AppTaxRecord>;
  accounts: Accounts;
  taxYear: string;
  /** Web's list page on the year, where receipts and account links are. */
  yearLink: WebLink;
  /** The connection dropped while open: typed values stay and writes wait for reconnection. */
  offline?: boolean;
  onClose: () => void;
  /** The write ended: the toast's words, and why the receipt alone did not save, if it did not. */
  onDone: (message: string, receiptNotice?: ReceiptNotice | null, tone?: ToastTone) => void;
}) {
  const writes = useTaxRecordWrites();
  const receipts = useReceiptDevice();
  const readingOn = receiptReadingFlagOn(useFeatures({ enabled: !offline }));
  const readingClient = useReceiptReadingClient();
  const [viewer, setViewer] = useState<TaxReceiptViewerState | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const reduceMotion = useReduceMotion();
  const [saving, setSaving] = useState(false);
  // The error and the delete confirmation belong to one sheet: a new sheet starts with neither,
  // and a fresh version of the same record keeps the conflict words.
  const [errorFor, setErrorFor] = useState<{ sheet: string; message: string } | null>(null);
  const [confirmingFor, setConfirmingFor] = useState<string | null>(null);
  const sheetScroll = useRef<ScreenHandle>(null);
  const record = sheet?.mode === "edit" ? records.find((r) => r.id === sheet.id) : undefined;
  const sheetKey = !sheet
    ? ""
    : sheet.mode === "add"
      ? `add-${sheet.requestKey}`
      : `${sheet.id}-${record?.updatedAt ?? ""}`;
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
  ) => {
    if (saved.result !== "saved" || !saved.id || receipt.kind !== "upload") {
      finish(saved.result, failed, RECORD_FORM.saved);
      return;
    }
    const uploaded: ReceiptUploadResult = await writes.uploadReceipt(saved.id, receipt.file);
    finish(
      "saved",
      failed,
      RECORD_FORM.saved,
      uploaded.kind === "saved"
        ? null
        : { tone: uploaded.kind === "note" ? "info" : "danger", message: uploaded.message },
    );
  };

  const lastAdd = useRef<{ sheet: string; body: string; key: string } | null>(null);
  const save = async (values: TaxRecordValues, receipt: ReceiptChange) => {
    if (!sheet || saving || offline) {
      return;
    }
    setSaving(true);
    setError(null);
    if (sheet.mode === "add") {
      // The same record tried again keeps its key, so an add that landed but timed out is not made
      // twice; a changed record is a new add with a new key.
      const body = JSON.stringify(values);
      const last = lastAdd.current;
      const key =
        last?.sheet !== sheetKey
          ? sheet.requestKey
          : last.body === body
            ? last.key
            : Crypto.randomUUID();
      lastAdd.current = { sheet: sheetKey, body, key };
      await finishWithReceipt(await writes.add(values, key), receipt, RECORD_FORM.addFailed);
      return;
    }
    const saved = await writes.update(sheet.id, values, { clearReceipt: receipt.kind === "clear" });
    await finishWithReceipt(saved, receipt, RECORD_FORM.saveFailed);
  };

  /** The camera, the photos or the files, then the file made ready (web's `prepareReceiptFile`). */
  const pickReceipt = receipts
    ? async (source: ReceiptSource): Promise<ReceiptPick> => {
        const picked = await receipts.pick(source);
        if (picked.kind !== "picked") {
          return picked;
        }
        return receipts.prepare(picked.file);
      }
    : undefined;

  // The viewed receipt's file, deleted when the viewer closes or the sheet goes.
  const viewedUri = viewer?.status === "ready" ? viewer.uri : null;
  useEffect(() => {
    if (!viewedUri) {
      return;
    }
    return () => {
      void receipts?.discard(viewedUri);
    };
  }, [viewedUri, receipts]);

  // Whether the viewer is still open, read after the download ends.
  const viewing = useRef(false);
  const viewReceipt = async () => {
    if (!receipts || !record || viewer) {
      return;
    }
    viewing.current = true;
    setOpenError(null);
    setViewer({ status: "loading" });
    const fetched = await receipts.download(record.id, record.receiptMimeType ?? null);
    if (!viewing.current) {
      // Closed while it downloaded: nothing shows it, so it goes now.
      if (fetched.kind === "ready") {
        void receipts.discard(fetched.uri);
      }
      return;
    }
    setViewer(
      fetched.kind === "ready" ? { status: "ready", uri: fetched.uri } : { status: "failed" },
    );
  };
  const closeViewer = () => {
    viewing.current = false;
    setViewer(null);
  };

  const openReceipt = async () => {
    if (!receipts || !record || viewer?.status !== "ready" || opening) {
      return;
    }
    setOpening(true);
    setOpenError(null);
    const outcome = await receipts.open(viewer.uri, record.receiptMimeType ?? null);
    setOpening(false);
    if (outcome === "failed") {
      setOpenError(RECEIPT.openFailed);
    }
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
          name: "",
          source: sheet.source,
          type: sheet.type,
          category: "",
          amount: null,
          date: firstDayOf(taxYear),
          frequency: "monthly",
          endDate: "",
          notes: "",
        }
      : record
        ? draftFrom(record)
        : null;
  const linked =
    record?.accountId != null
      ? accounts.find((a) => a.id === record.accountId)?.name?.trim() || RECORD_FORM.unnamedAccount
      : null;
  const elsewhere =
    sheet?.mode === "edit" && record
      ? record.source === "rental" || record.source === "savings"
        ? [website(yearLink, WEBSITE.linkRecord, "tax-record-link")]
        : []
      : [];

  return (
    <SheetModal
      visible={sheet !== null && initial !== null}
      animationType={reduceMotion ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : onClose}
    >
      {sheet && initial ? (
        <Screen testID="tax-record-sheet" keyboardAware sheet ref={sheetScroll}>
          <TaxRecordForm
            key={sheetKey}
            mode={sheet.mode}
            initial={withCategory(initial)}
            linkedAccount={linked}
            elsewhere={elsewhere}
            savedReceipt={
              record?.hasReceipt
                ? {
                    name:
                      record.receiptFilename ||
                      (record.receiptMimeType?.includes("pdf") ? "receipt.pdf" : "receipt"),
                    mimeType: record.receiptMimeType ?? null,
                  }
                : null
            }
            pickReceipt={pickReceipt}
            discardReceipt={receipts ? (file) => void receipts.discardChosen(file) : undefined}
            receiptReading={readingOn ? readingClient : null}
            onViewReceipt={receipts ? () => void viewReceipt() : undefined}
            saving={saving}
            error={error}
            offline={offline}
            onSave={(values, receipt) => void save(values, receipt)}
            onTry={() => setError(null)}
            onInvalid={() => sheetScroll.current?.scrollToTop()}
            onCancel={onClose}
            onDelete={() => setConfirming(true)}
          />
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
          {record ? (
            <SheetModal
              visible={viewer !== null}
              animationType={reduceMotion ? "none" : "slide"}
              presentationStyle="pageSheet"
              // The phone's own share sheet stands on this one while a receipt opens.
              onRequestClose={opening ? undefined : closeViewer}
            >
              {viewer ? (
                <Screen testID="tax-receipt-sheet" sheet>
                  <TaxReceiptViewer
                    recordName={record.name}
                    filename={
                      record.receiptFilename ||
                      (record.receiptMimeType?.includes("pdf") ? "receipt.pdf" : "receipt")
                    }
                    mimeType={record.receiptMimeType ?? null}
                    state={viewer}
                    opening={opening}
                    openError={openError}
                    onOpen={() => void openReceipt()}
                    onClose={closeViewer}
                  />
                </Screen>
              ) : null}
            </SheetModal>
          ) : null}
        </Screen>
      ) : null}
    </SheetModal>
  );
}

/** A link in the sheet to the website, saying truthfully where it goes. */
const website = (link: WebLink, label: string, testID: string) => ({
  label: link.exact ? label : OPEN_FLUMP_WEBSITE,
  accessibilityLabel: websiteButtonName(link, label),
  onPress: open(link),
  testID,
});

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
