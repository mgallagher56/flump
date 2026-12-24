import { isPageEnabled } from "@flump/api-contract";
import {
  deleteAllRecordsFor,
  EMPTY,
  OFF,
  otherDatesHeading,
  PAGE,
  RECORDS,
  sourceRecordsFor,
  TAX_FORM_OPENING,
} from "@flump/copy/selfAssessment";
import {
  calculatedInterestOffers,
  categorizeAccountType,
  estimateShareNotice,
  getCurrentUKTaxYear,
  getPreviousTaxYear,
  getTaxYearForRecordDate,
  getUkCalendarDate,
  getUkTaxYearContext,
  isBuyToLetAccount,
  isRecordActiveInTaxYear,
  rateDatesOnlyMortgages,
  recordGroup as groupOf,
  ratesContextForYear,
  selectSelfAssessmentPage,
  selectTaxPot,
  taxYearFromParam,
} from "@flump/finance-engine";
import type { MtdIncomeTaxPosition, TaxAccount, TaxRecord, TaxSource } from "@flump/finance-engine";
import { MoreHorizontal } from "@flump/icons/web";
import {
  Button,
  ButtonLink,
  CollapsibleDrawer,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  IconTile,
  InlineAlert,
  Menu,
  PageBody,
  PageHeader,
  TaxRatesStatusBanner,
} from "@repo/ui";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { LazyHistoryBars } from "~/components/charts/LazyHistoryBars/LazyHistoryBars";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { SectionIntro } from "~/features/intro/components/SectionIntro/SectionIntro";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { AddIncomeMenu } from "~/features/tax/components/AddIncomeMenu/AddIncomeMenu";
import { CalculatedFigures } from "~/features/tax/components/CalculatedFigures/CalculatedFigures";
import {
  LazyCopyTaxYearModal,
  preloadCopyTaxYearModal,
} from "~/features/tax/components/CopyTaxYearModal/lazyCopyTaxYearModal";
import { MtdNotice } from "~/features/tax/components/MtdNotice/MtdNotice";
import { TaxEstimateNotice } from "~/features/tax/components/TaxEstimateNotice/TaxEstimateNotice";
import { TaxHeadline, WORKINGS_TITLE } from "~/features/tax/components/TaxHeadline/TaxHeadline";
import { TaxRecordsTable } from "~/features/tax/components/TaxRecordsTable/TaxRecordsTable";
import { TaxReservePanel } from "~/features/tax/components/TaxReservePanel/TaxReservePanel";
import { TaxSourcesPanel } from "~/features/tax/components/TaxSourcesPanel/TaxSourcesPanel";
import { TaxYearBar } from "~/features/tax/components/TaxYearBar/TaxYearBar";
import { TaxYearComparison } from "~/features/tax/components/TaxYearComparison/TaxYearComparison";
import type { DriveReceiptsConfig } from "~/features/tax/driveReceipts";
import { useRatePeriodsEditor } from "~/features/tax/hooks/useRatePeriodsEditor";
import { useTaxRecordEditor } from "~/features/tax/hooks/useTaxRecordEditor";
import { mtdNoticeCopy } from "~/features/tax/mtdNotice";
import {
  addableEstimateFact,
  ESTIMATE_MISSING_PROMPT,
  recordTypeCounts,
  SOURCE_ICON,
  RECORD_GROUP_LABEL,
} from "~/features/tax/tax-labels";
import { SALARY_SETTINGS_PATH } from "~/features/tax/tax-paths";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { DEFAULT_PROFILE, useUserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.self-assessment";
import { PROFILE_VERSION_FIELD, versionField } from "~/services/conflict";
import { salaryProfileFirst, salarySacrificeProfileFirst } from "~/utils/profileFirst";
import {
  drawers,
  errorText,
  headerActions,
  numeric,
  otherDatesHeading as otherDatesHeadingStyle,
  pageRoot,
  recordGroup,
  recordGroupHeader,
  recordGroupHeading,
  recordGroupMeta,
  recordGroupTitles,
} from "./TaxContainer.styles";

/* The tax pot is behind an area that is off by default, so the page's first load carries none of it
   (W1 G11). If its file can't be fetched, the page goes without the card. */
const TaxPotCard = lazy(async () => {
  try {
    const module = await import("~/features/tax/components/TaxPotCard/TaxPotCard");
    return { default: module.TaxPotCard };
  } catch {
    return { default: () => null };
  }
});

/* Only for a year with pension payments, so it loads after the page too. If its file can't be
   fetched, the payments are still in the records and in the workings. */
const PensionPaymentsPanel = lazy(async () => {
  try {
    const module =
      await import("~/features/tax/components/PensionPaymentsPanel/PensionPaymentsPanel");
    return { default: module.PensionPaymentsPanel };
  } catch {
    return { default: () => null };
  }
});

/**
 * Adds "tax" to a stored list exactly as the settings toggle does (WhatYouUseTab): the list is kept
 * as it is, an empty list included, since that is the user's choice. Only an absent list uses the
 * default the toggle sees, the normalised profile default.
 */
const withTax = (list: Array<string> | null | undefined, absentDefault: ReadonlyArray<string>) => [
  ...(list ?? absentDefault).filter((k) => k !== "tax"),
  "tax",
];

/**
 * Self Assessment is opt-in (E16 D3-B, D9). Someone who has not turned it on sees one empty
 * state with one button, and no figures. Turning it on uses the same profile update as the
 * settings toggle (page, nav entry and dashboard widget), then reloads this page's data.
 */
const SelfAssessmentOff: FC<{
  enabledPages?: Array<string> | null;
  dashboardWidgets?: Array<string> | null;
  onEnabled: () => void;
}> = ({ enabledPages, dashboardWidgets, onEnabled }) => {
  const { updateProfile } = useUserProfile();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const turnOn = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateProfile({
        enabledPages: withTax(enabledPages, DEFAULT_PROFILE.enabledPages),
        dashboardWidgets: withTax(dashboardWidgets, DEFAULT_PROFILE.dashboardWidgets),
        // No dashboardWidgetOrder: the dashboard puts a newly shown section at the end.
      });
      onEnabled();
    } catch {
      setError(OFF.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageBody className={pageRoot()} data-testid="tax-page">
      <PageHeader
        description={PAGE.description}
        // The page icon; the empty state below has none, so one illustration is in view.
        illustration="empty-accounts"
        title={PAGE.title}
      />
      <EmptyState
        description={OFF.description}
        action={
          <Button pending={saving} type="button" variant="primary" onClick={() => void turnOn()}>
            {OFF.turnOn}
          </Button>
        }
        id="self-assessment-off"
        size="sm"
        tone="card"
        title={OFF.title}
      />
      {error ? (
        <p className={errorText()} role="alert">
          {error}
        </p>
      ) : null}
    </PageBody>
  );
};

const TaxContainer: FC = () => {
  const { userProfile, ...loaderData } = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();
  const [justEnabled, setJustEnabled] = useState(false);

  const enabledPages = (userProfile?.enabledPages ?? null) as Array<string> | null;
  const optedIn = justEnabled || isPageEnabled(enabledPages, "tax");

  if (!optedIn) {
    return (
      <SelfAssessmentOff
        dashboardWidgets={userProfile?.dashboardWidgets as Array<string> | null | undefined}
        enabledPages={enabledPages}
        onEnabled={() => {
          setJustEnabled(true);
          void revalidator.revalidate();
        }}
      />
    );
  }

  return (
    <SelfAssessmentPage
      accounts={loaderData.accounts ?? []}
      records={loaderData.records ?? []}
      userProfile={userProfile}
      mtdPosition={loaderData.mtdPosition}
      driveReceipts={loaderData.driveReceipts ?? null}
    />
  );
};

type LoaderData = ReturnType<typeof useLoaderData<typeof loader>>;

const TAX_INTRO = ["tax"] as const;

const SelfAssessmentPage: FC<{
  records: Array<TaxRecord>;
  userProfile: LoaderData["userProfile"];
  accounts?: LoaderData["accounts"];
  mtdPosition?: MtdIncomeTaxPosition;
  driveReceipts?: DriveReceiptsConfig | null;
}> = ({
  records: initialRecords,
  userProfile,
  accounts = [],
  mtdPosition = { kind: "none" },
  driveReceipts = null,
}) => {
  const [searchParams] = useSearchParams();

  // Which year's rates apply today, and whether that is a fallback (E22)
  const ratesContext = useMemo(() => getUkTaxYearContext(), []);
  const currentTaxYear = getCurrentUKTaxYear();

  // Saved figures only (audit slice 8): no browser baseline stands in for them.
  const profileSalary = salaryProfileFirst(userProfile);
  // The share of each rental property comes from its account (owner decision 6), never a field.
  const taxAccounts = accounts as ReadonlyArray<TaxAccount>;

  // Null while the salary is not known: the panels show the "add your salary" prompt, and the
  // calculation counts it as none.
  const [payeSalary, setPayeSalary] = useState<number | null>(profileSalary);
  // A saved figure that changes (a save here or elsewhere, then revalidation) replaces the field,
  // unless the user has an unsaved edit in it.
  const [seededSalary, setSeededSalary] = useState(profileSalary);
  if (seededSalary !== profileSalary) {
    setSeededSalary(profileSalary);
    if (payeSalary === seededSalary) {
      setPayeSalary(profileSalary);
    }
  }
  const [isProfileSaving, setIsProfileSaving] = useState<boolean>(false);
  const [workingsOpen, setWorkingsOpen] = useState<boolean>(false);

  // A source page's back link carries its year (`?year=2026-27`), so the list opens on it.
  const [chosenYear, setChosenYear] = useState<string>(
    () => taxYearFromParam(searchParams.get("year")) ?? currentTaxYear,
  );

  // The engine's page (selectSelfAssessmentPage): the years on offer, the year
  // shown, each year's estimate through the engine's
  // one rule (estimateInputsFor, as the Dashboard), and the shown year's figures. A
  // self-employed person's salary is not PAYE pay, and a year whose estimate depends on a fact
  // not set has no figure; a year whose rates are not published is refused, never a zero.
  const employmentType = userProfile?.employmentType ?? null;
  const taxRegion = userProfile?.taxRegion ?? null;
  // The saved pension method: salary sacrifice lowers the Class 1 pay the Class 4 maximum assumes.
  const isSalarySacrifice = salarySacrificeProfileFirst(userProfile);
  const page = useMemo(
    () =>
      selectSelfAssessmentPage({
        records: initialRecords,
        accounts: taxAccounts,
        facts: { employmentType, annualSalary: payeSalary, taxRegion, isSalarySacrifice },
        chosenYear,
        currentTaxYear,
      }),
    [
      initialRecords,
      taxAccounts,
      employmentType,
      payeSalary,
      taxRegion,
      isSalarySacrifice,
      chosenYear,
      currentTaxYear,
    ],
  );
  const availableYears = page.years;
  const selectedTaxYear = page.taxYear;

  const [isCopyModalOpen, setIsCopyModalOpen] = useState<boolean>(false);
  // The copy dialog is mounted on the first request and stays, so closing it runs as before.
  const [copyRequested, setCopyRequested] = useState(false);
  useEffect(preloadCopyTaxYearModal, []);

  const rateDates = useRatePeriodsEditor({ taxYear: selectedTaxYear });
  const editor = useTaxRecordEditor({
    records: initialRecords,
    taxYear: selectedTaxYear,
    accounts: taxAccounts,
    driveReceipts,
  });
  const { fetcher, saveOutcome } = editor;
  const { profile, updateProfile } = useUserProfile();

  // The tax pot (rollout flag `taxPot`, UK only): every bill still to come, from the estimates
  // above, whichever year is shown.
  const taxPotOn = useRolloutFeatures()?.includes("taxPot") ?? false;
  const { taxPotAccountId } = profile;
  // The choice being saved, so the figures change at once; null shows what is saved.
  const [savingPayments, setSavingPayments] = useState<boolean | null>(null);
  const taxPotPayments = savingPayments ?? profile.taxPotPaymentsOnAccount;
  const saveTaxPotPayments = async (taxPotPaymentsOnAccount: boolean) => {
    setSavingPayments(taxPotPaymentsOnAccount);
    try {
      await updateProfile({ taxPotPaymentsOnAccount });
    } finally {
      setSavingPayments(null);
    }
  };
  const [today] = useState(() => getUkCalendarDate(new Date()));
  const taxPot = useMemo(
    () =>
      taxPotOn
        ? selectTaxPot({
            years: page.recordYears,
            estimates: page.estimates,
            currentTaxYear,
            today,
            accounts: taxAccounts,
            accountId: taxPotAccountId,
            paymentsOnAccount: taxPotPayments,
          })
        : null,
    [
      taxPotOn,
      page.recordYears,
      page.estimates,
      currentTaxYear,
      today,
      taxAccounts,
      taxPotAccountId,
      taxPotPayments,
    ],
  );

  const [taxYearToDelete, setTaxYearToDelete] = useState<string | null>(null);
  const deleteTaxYearOutcome = useFetcherOutcome(fetcher, {
    onSuccess: () => setTaxYearToDelete(null),
  });

  // The salary save has a fetcher of its own, so the workings dialog shows only its own failure,
  // never a record save's or delete's from the shared editor fetcher.
  const profileFetcher = useFetcher();
  const {
    begin: beginProfileSave,
    dismiss: dismissProfileSave,
    error: profileSaveError,
  } = useFetcherOutcome(profileFetcher);
  const openWorkings = useCallback(() => {
    // A failure from an earlier visit is not news on reopening.
    dismissProfileSave();
    setWorkingsOpen(true);
  }, [dismissProfileSave]);

  const activeYearData = page.result;
  // The fact to add when the selected year's estimate cannot be worked out.
  const missingFact = addableEstimateFact(page.missing);
  // The one quiet line in place of the bill when the selected year's rates are not published.
  const refusalNotice = page.refusalNotice;

  const handleSaveProfile = useCallback(() => {
    setIsProfileSaving(true);
    beginProfileSave();
    void profileFetcher.submit(
      {
        intent: "update-profile",
        // Empty saves no salary (null); a typed 0 saves 0.
        annualSalary: payeSalary === null ? "" : payeSalary.toString(),
        ...versionField(userProfile, PROFILE_VERSION_FIELD),
      },
      { method: "POST" },
    );
    setTimeout(() => setIsProfileSaving(false), 800);
  }, [payeSalary, profileFetcher, userProfile, beginProfileSave]);

  const recordsInSelectedTaxYear = useMemo(
    () => initialRecords.filter((r) => getTaxYearForRecordDate(r.date) === selectedTaxYear),
    [initialRecords, selectedTaxYear],
  );
  const hasRecordsInYear = page.hasRecordsInYear;
  // The records drawer groups the year's records by income source.
  const sourceGroups = page.recordSources;
  // Records that count towards none of the years on offer (dated outside the supported years,
  // saved before the dialog checked). They stay listed under every year, so each can still be
  // opened, changed or deleted.
  const otherDateRecords = page.otherDateRecords;
  const isOtherDate = useCallback(
    (r: TaxRecord) => otherDateRecords.includes(r),
    [otherDateRecords],
  );

  const confirmDeleteTaxYear = () => {
    const recordIds = taxYearToDelete
      ? initialRecords
          .filter((r) => getTaxYearForRecordDate(r.date) === taxYearToDelete)
          .map((r) => r.id)
      : [];
    if (recordIds.length === 0) {
      setTaxYearToDelete(null);
      return;
    }
    deleteTaxYearOutcome.begin();
    void fetcher.submit(
      { intent: "delete-tax-year", recordIds: JSON.stringify(recordIds) },
      { method: "POST" },
    );
  };

  // "Add an expense" starts on the source of the year's first income outside PAYE (rent, say).
  const expenseSource: TaxSource =
    initialRecords.find(
      (r) =>
        r.source !== "paye" && r.type === "income" && isRecordActiveInTaxYear(r, selectedTaxYear),
    )?.source ?? "self-employed";
  const previousTaxYear = getPreviousTaxYear(selectedTaxYear);
  const countFormat = new Intl.NumberFormat("en-GB");

  // Compact in the Income sources panel, where it sits under a list; full size where it is the
  // page's one action (the empty state and the hero), like the other empty-state buttons.
  const addIncomeMenu = (size: "sm" | "md") => (
    <AddIncomeMenu
      onAdd={editor.openAdd}
      onAddPensionPayment={editor.openAddPensionPayment}
      onCopyFromLastYear={() => {
        setCopyRequested(true);
        setIsCopyModalOpen(true);
      }}
      size={size}
    />
  );
  const addIncome = addIncomeMenu("md");
  const addIncomeInPanel = addIncomeMenu("sm");
  // The one "Unverified estimate" notice goes only where an estimate is shown: a year with
  // untaxed income outside PAYE, which the engine says by giving an estimate or naming the fact it
  // is missing. A year with expenses only, or ISA interest only, has no estimate, so no notice.
  const hasNonPayeIncome = activeYearData !== undefined || missingFact !== null;
  // The tax pot shows other years' estimates too, so it brings the notice with it.
  const showEstimate = activeYearData !== undefined || (taxPot?.monthly ?? null) !== null;
  // The workings are offered with an estimate, and while one fact it needs is missing.
  const workingsOffered = hasNonPayeIncome && initialRecords.length > 0;
  // Rental records counted in full until they are linked (owner decision 6), and the share each
  // linked property gives, read from Accounts.
  const share = estimateShareNotice(page, taxPot);
  const offers = calculatedInterestOffers({
    accounts: taxAccounts,
    records: initialRecords,
    taxYear: selectedTaxYear,
  });
  const unknownAction =
    missingFact === "selfEmploymentRecords" ? (
      <Button
        size="sm"
        type="button"
        variant="secondary"
        onClick={() => editor.openAdd("self-employed", "income")}
      >
        {ESTIMATE_MISSING_PROMPT.selfEmploymentRecords.actionLabel}
      </Button>
    ) : missingFact === "annualSalary" ? (
      <ButtonLink asChild size="sm" variant="secondary">
        <Link to={SALARY_SETTINGS_PATH}>{ESTIMATE_MISSING_PROMPT.annualSalary.actionLabel}</Link>
      </ButtonLink>
    ) : undefined;

  return (
    <PageBody className={pageRoot()} data-testid="tax-page">
      {/* The section's first-visit intro; its action adds a first record. */}
      <SectionIntro
        enabledPages={profile.enabledPages}
        introsSeen={profile.introsSeen}
        onAction={() => editor.openAdd("self-employed", "income")}
        onSeen={(introsSeen) => updateProfile({ introsSeen })}
        sections={TAX_INTRO}
      />
      <PageHeader
        titleAside={<PageHelp page="tax" />}
        illustration="empty-accounts"
        title={PAGE.title}
        subtitle={PAGE.description}
        actions={
          <div className={headerActions()}>
            <TaxYearBar
              years={availableYears}
              selectedYear={selectedTaxYear}
              onSelectYear={setChosenYear}
            />
            {/* The year's own actions beside its select, at every width (Marc, 20 Dec 2026, A14). */}
            {recordsInSelectedTaxYear.length > 0 ? (
              <Menu
                align="end"
                aria-label={`More for ${selectedTaxYear}`}
                id="tax-year-menu"
                items={[
                  {
                    id: "delete-tax-year",
                    label: deleteAllRecordsFor(selectedTaxYear),
                    tone: "danger",
                    onSelect: () => setTaxYearToDelete(selectedTaxYear),
                  },
                ]}
                trigger={
                  <IconButton label={`More for ${selectedTaxYear}`} size="sm" variant="outline">
                    <Icon icon={MoreHorizontal} size="sm" stamp="small" />
                  </IconButton>
                }
              />
            ) : null}
          </div>
        }
      />

      {/* One quiet notice per surface (UX P4): a refused year shows only its refusal line. */}
      {refusalNotice ? null : (
        <TaxRatesStatusBanner {...ratesContextForYear(selectedTaxYear, ratesContext)} />
      )}

      {/* An open dialog shows its own save failure: the page under it is hidden from screen
          readers while it is open. */}
      {saveOutcome.error && !editor.isRecordDialogOpen && !workingsOpen ? (
        <p className={errorText()} role="alert">
          {saveOutcome.error}
        </p>
      ) : null}

      {editor.openingSlowly || rateDates.openingSlowly ? (
        <InlineAlert tone="info">{TAX_FORM_OPENING}</InlineAlert>
      ) : null}

      {editor.receiptPlusPrompt && !editor.isRecordDialogOpen ? (
        <PlusPrompt kind="receipts" refused />
      ) : null}

      {editor.receiptNotice && !editor.isRecordDialogOpen ? (
        <p className={errorText()} role="alert">
          {editor.receiptNotice}
        </p>
      ) : null}

      {initialRecords.length === 0 ? (
        // Nothing added in any year: the page's one empty state and its one button (P54), not a
        // "Not set" bill card.
        <EmptyState
          action={addIncome}
          description={EMPTY.description}
          id="tax-empty"
          size="sm"
          tone="card"
          title={EMPTY.title}
        />
      ) : (
        <TaxHeadline
          emptyAction={hasRecordsInYear ? undefined : addIncome}
          onAddExpense={() => editor.openAdd(expenseSource, "expense")}
          result={activeYearData}
          onHome={selectedTaxYear === currentTaxYear}
          taxYear={selectedTaxYear}
          unknownAction={refusalNotice ? undefined : unknownAction}
          onOpenWorkings={workingsOffered ? openWorkings : undefined}
          unknownPrompt={
            refusalNotice ?? (missingFact ? ESTIMATE_MISSING_PROMPT[missingFact].prompt : undefined)
          }
        />
      )}

      {/* How the estimate is worked out: a dialog opened from the bill's info button (Marc, 20 Dec
          2026, A9), or from beside the prompt while the estimate is unknown, so the salary can be
          typed in there. */}
      {workingsOffered ? (
        <Dialog
          id="tax-workings"
          open={workingsOpen}
          size="lg"
          title={WORKINGS_TITLE}
          onOpenChange={setWorkingsOpen}
        >
          <TaxReservePanel
            taxYear={selectedTaxYear}
            result={activeYearData}
            totalIncome={page.workingsTotalIncome}
            payeSalary={payeSalary}
            onPayeSalaryChange={setPayeSalary}
            onSave={handleSaveProfile}
            saveError={profileSaveError}
            saving={isProfileSaving}
          />
        </Dialog>
      ) : null}

      {taxPot ? (
        <Suspense fallback={null}>
          <TaxPotCard
            currentTaxYear={currentTaxYear}
            pot={taxPot}
            onSave={(accountId) => updateProfile({ taxPotAccountId: accountId })}
            onSaveCovers={saveTaxPotPayments}
          />
        </Suspense>
      ) : null}

      <TaxSourcesPanel
        // The add menu sits in the hero or the empty state until the year has records, so it is
        // never offered twice (P25).
        action={hasRecordsInYear ? addIncomeInPanel : undefined}
        btlAccounts={(
          accounts as Array<{
            id?: string;
            name?: string;
            type?: string;
            accountSubtype?: string | null;
          }>
        )
          .filter((a) => categorizeAccountType(a.type) === "mortgages" && isBuyToLetAccount(a))
          .map((a) => ({ id: String(a.id ?? ""), name: String(a.name ?? "Buy-to-let mortgage") }))}
        records={initialRecords}
        taxYear={selectedTaxYear}
      />

      {page.pension ? (
        <Suspense fallback={null}>
          <PensionPaymentsPanel payments={page.pension} onAdd={editor.openAddPensionPayment} />
        </Suspense>
      ) : null}

      {/* Making Tax Digital (E28): with the income sources it is about, apart from the header's notice. */}
      <MtdNotice copy={mtdNoticeCopy(mtdPosition)} />

      <CalculatedFigures
        offers={offers}
        pending={editor.saving}
        taxYear={selectedTaxYear}
        onAdd={editor.addCalculated}
        onEditRateDates={rateDates.open}
        rateDatesOnly={rateDatesOnlyMortgages({
          accounts: taxAccounts,
          records: initialRecords,
          taxYear: selectedTaxYear,
        })}
      />

      <LazyHistoryBars
        card
        bars={page.incomeBars}
        of="taxYears"
        headingLevel="h2"
        id="tax-income-by-year"
      />

      <div className={drawers()}>
        {hasRecordsInYear || otherDateRecords.length > 0 ? (
          <CollapsibleDrawer title={RECORDS.drawer} variant="quiet">
            {/* One table per income source, in the page's source order. */}
            {sourceGroups.length > 0 ? (
              sourceGroups.map((source) => (
                <div key={source} className={recordGroup()} data-testid={`tax-records-${source}`}>
                  <div className={recordGroupHeader()}>
                    <IconTile domain="tax" icon={SOURCE_ICON[source]} size={32} />
                    <div className={recordGroupTitles()}>
                      <h3 className={recordGroupHeading()}>{RECORD_GROUP_LABEL[source]}</h3>
                      <p className={recordGroupMeta()}>
                        {recordTypeCounts(
                          initialRecords.filter(
                            (r) =>
                              groupOf(r) === source && isRecordActiveInTaxYear(r, selectedTaxYear),
                          ),
                        )}
                      </p>
                    </div>
                  </div>
                  <TaxRecordsTable
                    caption={sourceRecordsFor(RECORD_GROUP_LABEL[source], selectedTaxYear)}
                    include={(r) =>
                      groupOf(r) === source && isRecordActiveInTaxYear(r, selectedTaxYear)
                    }
                    records={initialRecords}
                    taxYear={selectedTaxYear}
                    onEdit={editor.openEdit}
                    onDelete={editor.requestDelete}
                    onViewReceipt={editor.viewReceipt}
                    onAdd={() =>
                      source === "pension"
                        ? editor.openAddPensionPayment()
                        : editor.openAdd(source, "income")
                    }
                  />
                </div>
              ))
            ) : (
              <TaxRecordsTable
                records={initialRecords}
                taxYear={selectedTaxYear}
                onEdit={editor.openEdit}
                onDelete={editor.requestDelete}
                onViewReceipt={editor.viewReceipt}
                onAdd={() => editor.openAdd("self-employed", "income")}
              />
            )}
            {otherDateRecords.length > 0 ? (
              <>
                <h3 className={otherDatesHeadingStyle()}>
                  {otherDatesHeading(otherDateRecords.length)}
                </h3>
                <TaxRecordsTable
                  caption="Records on other dates"
                  include={isOtherDate}
                  records={initialRecords}
                  taxYear={selectedTaxYear}
                  onEdit={editor.openEdit}
                  onDelete={editor.requestDelete}
                  onViewReceipt={editor.viewReceipt}
                  onAdd={() => editor.openAdd("self-employed", "income")}
                />
              </>
            ) : null}
          </CollapsibleDrawer>
        ) : null}

        {page.comparisonYears.length > 1 ? (
          <CollapsibleDrawer title="Year by year" variant="quiet">
            <TaxYearComparison
              years={page.comparisonYears}
              selectedYear={selectedTaxYear}
              refusedYears={page.estimates.refused}
              results={page.estimates.results}
              salaryKnown={payeSalary !== null}
            />
          </CollapsibleDrawer>
        ) : null}
      </div>

      {/* The page's one notice, at its foot, under everything it covers. */}
      {showEstimate ? (
        <TaxEstimateNotice
          scottish={taxRegion === "SCOTLAND"}
          shareNotice={share?.notice ?? null}
          shareYears={share?.years}
        />
      ) : null}

      {editor.dialogs}
      {rateDates.dialog}

      {copyRequested ? (
        <Suspense fallback={null}>
          <LazyCopyTaxYearModal
            open={isCopyModalOpen}
            onClose={() => setIsCopyModalOpen(false)}
            records={initialRecords}
            initialSourceSection="all"
            initialSourceYear={previousTaxYear}
            initialTargetYear={selectedTaxYear}
            availableYears={availableYears}
          />
        </Suspense>
      ) : null}

      <ConfirmDialog
        scope="bulk"
        open={taxYearToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTaxYearToDelete(null);
            deleteTaxYearOutcome.dismiss();
          }
        }}
        pending={deleteTaxYearOutcome.pending}
        error={deleteTaxYearOutcome.error}
        title={
          <>
            Delete all{" "}
            <span className={numeric()}>{countFormat.format(recordsInSelectedTaxYear.length)}</span>{" "}
            records for <span className={numeric()}>{taxYearToDelete}</span>?
          </>
        }
        description={
          <>
            Deletes the{" "}
            <span className={numeric()}>{countFormat.format(recordsInSelectedTaxYear.length)}</span>{" "}
            records dated in <span className={numeric()}>{taxYearToDelete}</span>. Records that
            started in an earlier year and repeat into this one are kept. This cannot be undone.
          </>
        }
        confirmLabel="Delete records"
        tone="danger"
        onConfirm={confirmDeleteTaxYear}
      />
    </PageBody>
  );
};

export default TaxContainer;
