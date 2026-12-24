import {
  addableEstimateFact,
  ESTIMATE_MISSING_PROMPT,
  noRecordsFor,
  noticeLead,
  PAGE,
  RECORDS,
  RENTAL_SHARE_NOTICE,
  SOURCE_DESCRIPTION,
  SOURCE_PAGE,
} from "@flump/copy/selfAssessment";
import {
  isRecordActiveInTaxYear,
  recordGroup,
  taxYearToParam,
} from "@flump/finance-engine/self-assessment";
import type { TaxSource } from "@flump/finance-engine/self-assessment";
import * as Crypto from "expo-crypto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { AllowanceComparison } from "../../components/AllowanceComparison/AllowanceComparison";
import { Button } from "../../components/Button/Button";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { OptionList } from "../../components/OptionList/OptionList";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { TaxRecordList } from "../../components/TaxRecordList/TaxRecordList";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import type { ToastTone } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useReceiptNoticeShown } from "../../features/receipts/useReceiptNotice";
import type { ReceiptNotice } from "../../features/receipts/useReceiptNotice";
import { useSelfAssessmentSourceData } from "../../features/tax/useSelfAssessmentData";
import type { SelfAssessmentSourceDataState } from "../../features/tax/useSelfAssessmentData";
import { ShellContext } from "../../navigation/shell";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { Offline } from "../Offline/Offline";
import { FiguresToCheck } from "../SelfAssessment/FiguresToCheck";
import { RecordSheet, SelfAssessmentOff } from "../SelfAssessment/SelfAssessment";
import type { RecordSheetState } from "../SelfAssessment/SelfAssessment";
import { useFiguresInProgress } from "../SelfAssessment/useFiguresInProgress";
import type { FiguresInProgress } from "../SelfAssessment/useFiguresInProgress";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./SelfAssessmentSource.styles";

/** A pushed page: the header pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

export interface SelfAssessmentSourceProps {
  source: TaxSource;
  /** The `?year=` param of the link that opened the page ("2026-27"). */
  yearParam: string | null | undefined;
  onSignOut: () => void;
  marketingOrigin: string;
  /** Opens another income source's page (the self-employed page, from the missing-income prompt). */
  onOpenSource: (source: TaxSource, yearParam: string) => void;
  /** Opens the Pay tab, where the salary is saved (decision 4). */
  onOpenPay: () => void;
  /** Opens the app's own Accounts, where a rental property's share is set. */
  onOpenAccounts: () => void;
  /** Opens the Work log and invoicing screen (E12 S23, on the self-employed source page). */
  onOpenInvoicing: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * One income source's page (E12 S13, plan 9.10d): web's `TaxSourceContainer` in its order and
 * words. The tax year, the income and expenses for it, the one notice when there is an estimate, the allowance comparison and interest figures to check where the source has them, and the records
 * with "Add income" and "Add expense".
 * Offline it shows `Offline`: tax records are not kept on the phone (decision 5).
 */
export function SelfAssessmentSource({
  source,
  yearParam,
  onSignOut,
  marketingOrigin,
  onOpenSource,
  onOpenPay,
  onOpenAccounts,
  onOpenInvoicing,
  now = () => new Date(),
}: SelfAssessmentSourceProps) {
  const shell = useContext(ShellContext);
  const offline = shell?.offline ?? false;
  // The year chosen on screen, starting from the link's (web's `?year=` param).
  const [chosenParam, setChosenParam] = useState(yearParam);
  // Held above the offline gate so an open sheet keeps what was typed when the connection drops.
  const [sheet, setSheet] = useState<RecordSheetState>(null);
  const figures = useFiguresInProgress();
  const data = useSelfAssessmentSourceData(source, chosenParam, { online: !offline, now });
  const skeleton = useDelayedLoading(data.status === "loading");
  const screenRef = useRef<ScreenHandle>(null);
  const showMessages = useCallback(() => screenRef.current?.scrollToTop(), []);
  if (offline && sheet === null && !figures.inUse) {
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
    <Screen edges={EDGES} column="wide" testID="self-assessment-source" ref={screenRef}>
      {/* The title is the header's page title. */}
      <Text color="secondary">{SOURCE_DESCRIPTION[source]}</Text>
      {data.status === "error" ? (
        <ErrorState
          heading={PAGE.loadErrorHeading}
          body={
            data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
          }
          retryLabel={CHECK_IN.tryAgain}
          testID="self-assessment-source-error"
          retryTestID="self-assessment-source-retry"
          onRetry={data.retry}
        />
      ) : data.status === "loading" ? (
        skeleton ? (
          <HeroFigure
            label={SOURCE_PAGE.income}
            value={null}
            loading
            loadingLabel={PAGE.loading}
            testID="self-assessment-source-loading"
          />
        ) : null
      ) : data.status === "off" ? (
        // Switched off: web's one button, as on the list page.
        <SelfAssessmentOff profile={data.profile} />
      ) : (
        <Ready
          source={source}
          data={data}
          offline={offline}
          sheet={sheet}
          onSheetChange={setSheet}
          figures={figures}
          onChooseYear={(year) => setChosenParam(taxYearToParam(year))}
          onOpenSource={onOpenSource}
          onOpenPay={onOpenPay}
          onOpenAccounts={onOpenAccounts}
          onOpenInvoicing={onOpenInvoicing}
          onMessage={showMessages}
        />
      )}
    </Screen>
  );
}

type ReadyData = Extract<SelfAssessmentSourceDataState, { status: "ready" }>;

function Ready({
  source,
  data,
  offline,
  sheet,
  onSheetChange: setSheet,
  figures,
  onChooseYear,
  onOpenSource,
  onOpenPay,
  onOpenAccounts,
  onOpenInvoicing,
  onMessage,
}: {
  source: TaxSource;
  data: ReadyData;
  offline: boolean;
  sheet: RecordSheetState;
  onSheetChange: (sheet: RecordSheetState) => void;
  figures: FiguresInProgress;
  onChooseYear: (year: string) => void;
  onOpenSource: SelfAssessmentSourceProps["onOpenSource"];
  onOpenPay: () => void;
  onOpenAccounts: () => void;
  onOpenInvoicing: () => void;
  onMessage: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { page, records, accounts, scottish } = data;
  const { taxYear, estimate, comparison, refusalNotice, recordCount } = page;
  const yearParam = taxYearToParam(taxYear);
  const [toast, setToast] = useState<{
    message: string;
    tone: ToastTone | undefined;
    count: number;
  } | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<ReceiptNotice | null>(null);
  const toasts = useRef(0);
  useReceiptNoticeShown(receiptNotice, onMessage);
  const showToast = (message: string, tone?: ToastTone) => {
    toasts.current += 1;
    setToast({ message, tone, count: toasts.current });
  };
  const openAdd = (type: "income" | "expense") =>
    setSheet({ mode: "add", source, type, requestKey: Crypto.randomUUID() });
  const missingFact = addableEstimateFact(page.missing);
  const caption = source === "rental" ? SOURCE_PAGE.wholeProperty : SOURCE_PAGE.thisYear;
  const shareNotice = page.shareNotice;
  const share = shareNotice ? RENTAL_SHARE_NOTICE[shareNotice] : null;
  const inYear = records.filter(
    (r) => recordGroup(r) === source && isRecordActiveInTaxYear(r, taxYear),
  );

  const addButtons = (
    <View style={styles.actions}>
      <Button
        label={SOURCE_PAGE.addIncome}
        icon="plus"
        variant="outline"
        size="sm"
        testID="self-assessment-source-add-income"
        onPress={() => openAdd("income")}
      />
      <Button
        label={SOURCE_PAGE.addExpense}
        icon="plus"
        variant="outline"
        size="sm"
        testID="self-assessment-source-add-expense"
        onPress={() => openAdd("expense")}
      />
    </View>
  );

  return (
    <>
      {toast ? (
        <Toast
          key={toast.count}
          message={toast.message}
          tone={toast.tone}
          onInPage={onMessage}
          testID="self-assessment-source-toast"
        />
      ) : null}
      {receiptNotice ? (
        <InlineAlert
          haptic={false}
          tone={receiptNotice.tone}
          message={receiptNotice.message}
          // Said by `useReceiptNoticeShown` on both platforms, after the saved toast, so once.
          announce={false}
          testID="self-assessment-source-receipt-notice"
        />
      ) : null}
      <OptionList
        label={PAGE.taxYear}
        options={page.years.map((year) => ({ value: year, label: year }))}
        value={taxYear}
        variant="segmented"
        onChange={(year) => {
          figures.setAddError(null);
          onChooseYear(year);
        }}
        testID="self-assessment-source-year"
      />
      {source === "self-employed" ? (
        <Button
          label={SOURCE_PAGE.workLogAndInvoicing}
          variant="outline"
          size="sm"
          accessibilityRole="link"
          testID="self-assessment-source-invoicing"
          onPress={onOpenInvoicing}
        />
      ) : null}
      {recordCount > 0 ? (
        <KpiStrip
          items={[
            {
              key: "income",
              label: SOURCE_PAGE.income,
              value: page.income,
              caption,
            },
            {
              key: "expenses",
              label: SOURCE_PAGE.expenses,
              value: page.expenses > 0 ? page.expenses : null,
              notSetLabel: SOURCE_PAGE.noExpenses,
              caption,
            },
          ]}
          testID="self-assessment-source-strip"
        />
      ) : null}
      {comparison ? (
        <AllowanceComparison
          comparison={comparison.value}
          allowanceUsedInEstimate={comparison.used}
          ownershipSharePct={source === "rental" ? (page.rentalShare ?? undefined) : undefined}
          routesTie={source === "rental" ? estimate?.propertyRoutesTie : undefined}
          onOpenSource={(url) => void Linking.openURL(url)}
          unknownEstimate={
            refusalNotice ? (
              <Text color="secondary">{refusalNotice}</Text>
            ) : missingFact ? (
              <View style={styles.group}>
                <Text color="secondary">{ESTIMATE_MISSING_PROMPT[missingFact].prompt}</Text>
                <Button
                  label={ESTIMATE_MISSING_PROMPT[missingFact].actionLabel}
                  variant="link"
                  size="sm"
                  accessibilityRole="link"
                  testID="self-assessment-source-missing"
                  onPress={
                    missingFact === "annualSalary"
                      ? onOpenPay
                      : source === "self-employed"
                        ? () => openAdd("income")
                        : () => onOpenSource("self-employed", yearParam)
                  }
                />
              </View>
            ) : undefined
          }
          // The page's one notice, under what it covers, only with an estimate (web's).
          notice={
            estimate ? (
              <View style={styles.group}>
                <ProjectionNotice
                  lead={noticeLead(scottish, shareNotice)}
                  testID="self-assessment-source-notice"
                />
                {share?.link ? (
                  <Button
                    label={share.link}
                    variant="link"
                    size="sm"
                    accessibilityRole="link"
                    testID="self-assessment-source-share-accounts"
                    onPress={onOpenAccounts}
                  />
                ) : null}
              </View>
            ) : undefined
          }
          testID="self-assessment-source-comparison"
        />
      ) : null}
      <FiguresToCheck
        accounts={accounts}
        records={records}
        taxYear={taxYear}
        source={source}
        offline={offline}
        onDone={showToast}
        progress={figures}
        testID="self-assessment-source-figures"
      />
      <View style={styles.section} testID="self-assessment-source-records">
        <SectionHeader title={SOURCE_PAGE.records} />
        {recordCount > 0 ? (
          <>
            {addButtons}
            <TaxRecordList
              records={inYear}
              onOpen={(id) => setSheet({ mode: "edit", id })}
              testID="self-assessment-source-list"
            />
          </>
        ) : (
          <>
            <EmptyState
              title={noRecordsFor(taxYear)}
              description={RECORDS.emptyDescription}
              testID="self-assessment-source-empty"
            />
            {addButtons}
          </>
        )}
      </View>
      <RecordSheet
        sheet={sheet}
        records={records}
        accounts={accounts}
        taxYear={taxYear}
        offline={offline}
        onClose={() => setSheet(null)}
        onNext={setSheet}
        onDone={(message, notice, tone) => {
          setReceiptNotice(notice ?? null);
          setSheet(null);
          showToast(message, tone);
        }}
      />
    </>
  );
}
