import {
  getCurrentUKTaxYear,
  isRecordActiveInTaxYear,
  selectSelfAssessmentSource,
  taxYearToParam,
} from "@flump/finance-engine";
import type { TaxSource } from "@flump/finance-engine";
import { ClipboardList, List, Plus } from "@flump/icons/web";
import {
  Button,
  ButtonLink,
  CollapsibleDrawer,
  EmptyState,
  Icon,
  KpiCard,
  KpiStrip,
  PageBody,
  PageHeader,
  PageSection,
} from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import { AllowanceComparison } from "~/features/tax/components/AllowanceComparison/AllowanceComparison";
import { CalculatedFigures } from "~/features/tax/components/CalculatedFigures/CalculatedFigures";
import { TaxEstimateNotice } from "~/features/tax/components/TaxEstimateNotice/TaxEstimateNotice";
import { TaxRecordsTable } from "~/features/tax/components/TaxRecordsTable/TaxRecordsTable";
import { TaxYearBar } from "~/features/tax/components/TaxYearBar/TaxYearBar";
import { useRatePeriodsEditor } from "~/features/tax/hooks/useRatePeriodsEditor";
import { useTaxRecordEditor } from "~/features/tax/hooks/useTaxRecordEditor";
import { calculatedInterestOffers, rateDatesOnlyMortgages } from "~/features/tax/linkedAccounts";
import type { TaxAccount } from "~/features/tax/linkedAccounts";
import { selfAssessmentPath, sourcePagePath } from "~/features/tax/source-pages";
import {
  addableEstimateFact,
  ESTIMATE_MISSING_PROMPT,
  SALARY_SETTINGS_PATH,
  SOURCE_LABEL,
} from "~/features/tax/tax-labels";
import type { loader } from "~/routes/app.self-assessment_.$source";
import { salaryProfileFirst, salarySacrificeProfileFirst } from "~/utils/profileFirst";
import { addActions, errorText, headerActions, pageRoot } from "./TaxSourceContainer.styles";

/** What each page says under its title: one sentence, no figures. */
const DESCRIPTION: Record<TaxSource, string> = {
  "self-employed": "Income and expenses from working for yourself, for one tax year.",
  rental: "Rent and expenses for the whole property, for one tax year.",
  savings: "Interest, dividends and fees, for one tax year. Fees are not taken off for tax.",
  paye: "Bonuses, taxable benefits and pension contributions on top of your salary.",
};

/**
 * One income source's page: its income and expenses for a tax year, the allowance beside the
 * recorded expenses (self-employed and rental), and its records, with adding, editing and
 * deleting scoped to the source. The tax year comes from `?year=2026-27`, the current year by
 * default; changing it keeps the page and updates the link.
 */
const TaxSourceContainer: FC = () => {
  const { source, records = [], userProfile, accounts = [] } = useLoaderData<typeof loader>();
  const taxAccounts = accounts as ReadonlyArray<TaxAccount>;
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTaxYear = getCurrentUKTaxYear();

  // The estimate uses the saved profile salary and region, and each rental property's share from
  // Accounts, as the list page does, through the engine's one rule (estimateInputsFor): a
  // self-employed person's salary is not PAYE pay, and an estimate that depends on a fact not set
  // is unknown, as on the Dashboard. The source's totals do not depend on the salary, so the
  // engine reads them from its ledger either way (selectSelfAssessmentSource).
  const employmentType = userProfile?.employmentType ?? null;
  const taxRegion = userProfile?.taxRegion ?? null;
  const isSalarySacrifice = salarySacrificeProfileFirst(userProfile);
  const annualSalary = salaryProfileFirst(userProfile);
  const yearParam = searchParams.get("year");
  const page = useMemo(
    () =>
      selectSelfAssessmentSource({
        source,
        records,
        accounts: taxAccounts,
        facts: { employmentType, annualSalary, taxRegion, isSalarySacrifice },
        yearParam,
        currentTaxYear,
      }),
    [
      source,
      records,
      taxAccounts,
      employmentType,
      annualSalary,
      taxRegion,
      isSalarySacrifice,
      yearParam,
      currentTaxYear,
    ],
  );
  const { years, taxYear } = page;
  const selectYear = (year: string) =>
    setSearchParams({ year: taxYearToParam(year) }, { replace: true, preventScrollReset: true });

  const rateDates = useRatePeriodsEditor({ taxYear });
  const editor = useTaxRecordEditor({ records, taxYear, accounts: taxAccounts });

  // One share for every rental record in the year, when they share one, for the comparison's note.
  const rentalShare = page.rentalShare;
  const offers =
    source === "rental" || source === "savings"
      ? calculatedInterestOffers({ accounts: taxAccounts, records, taxYear }).filter((o) =>
          source === "rental" ? o.kind === "mortgage_interest" : o.kind === "savings_interest",
        )
      : [];
  const shareNotice = page.shareNotice;
  const estimate = page.estimate;
  const missingFact = page.missing ? addableEstimateFact(page.missing) : null;
  // The one quiet line in place of the estimate when the year's rates are not published.
  const refusalNotice = page.refusalNotice;

  const label = SOURCE_LABEL[source];
  const { income, expenses, recordCount, comparison } = page;

  const addButtons = (
    <span className={addActions()}>
      <Button
        size="sm"
        type="button"
        variant="outline"
        onClick={() => editor.openAdd(source, "income")}
      >
        <Icon icon={Plus} size="sm" stamp="small" />
        Add income
      </Button>
      <Button
        size="sm"
        type="button"
        variant="outline"
        onClick={() => editor.openAdd(source, "expense")}
      >
        <Icon icon={Plus} size="sm" stamp="small" />
        Add expense
      </Button>
    </span>
  );

  return (
    <PageBody className={pageRoot()} data-testid="tax-source-page">
      <BackLink to={selfAssessmentPath(taxYear)}>Back to Self Assessment</BackLink>

      <PageHeader
        actions={
          source === "self-employed" ? (
            <div className={headerActions()}>
              <TaxYearBar years={years} selectedYear={taxYear} onSelectYear={selectYear} />
              <ButtonLink asChild size="sm" variant="outline">
                <Link to="/app/invoicing">
                  <Icon icon={ClipboardList} size="sm" stamp="small" />
                  Work log and invoicing
                </Link>
              </ButtonLink>
            </div>
          ) : (
            <TaxYearBar years={years} selectedYear={taxYear} onSelectYear={selectYear} />
          )
        }
        description={DESCRIPTION[source]}
        illustration="empty-accounts"
        title={label}
      />

      {editor.saveOutcome.error && !editor.isRecordDialogOpen ? (
        <p className={errorText()} role="alert">
          {editor.saveOutcome.error}
        </p>
      ) : null}

      {editor.receiptPlusPrompt && !editor.isRecordDialogOpen ? (
        <PlusPrompt kind="receipts" refused />
      ) : null}

      {editor.receiptNotice && !editor.isRecordDialogOpen ? (
        <p className={errorText()} role="alert">
          {editor.receiptNotice}
        </p>
      ) : null}

      {recordCount > 0 ? (
        <KpiStrip columns={2}>
          <KpiCard
            label="Income"
            subtext={source === "rental" ? "Whole property, this tax year" : "This tax year"}
            value={income}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            label="Expenses"
            notSetLabel="No expenses recorded"
            subtext={source === "rental" ? "Whole property, this tax year" : "This tax year"}
            value={expenses > 0 ? expenses : null}
            valueFormat={{ fractionDigits: 0 }}
          />
        </KpiStrip>
      ) : null}

      {comparison ? (
        <AllowanceComparison
          allowanceUsedInEstimate={comparison.used}
          comparison={comparison.value}
          // The page's one notice, at the foot of the comparison it covers, only with an
          // estimate. Inside the section, so a closed section leaves no notice and rule of its
          // own under the header (A11).
          notice={
            estimate ? (
              <TaxEstimateNotice scottish={taxRegion === "SCOTLAND"} shareNotice={shareNotice} />
            ) : undefined
          }
          ownershipSharePct={source === "rental" ? (rentalShare ?? undefined) : undefined}
          routesTie={source === "rental" ? estimate?.propertyRoutesTie : undefined}
          unknownEstimate={
            refusalNotice ? (
              <span>{refusalNotice}</span>
            ) : missingFact ? (
              <>
                <span>{ESTIMATE_MISSING_PROMPT[missingFact].prompt}</span>{" "}
                <Link
                  to={
                    missingFact === "annualSalary"
                      ? SALARY_SETTINGS_PATH
                      : sourcePagePath("self-employed", taxYear)
                  }
                >
                  {ESTIMATE_MISSING_PROMPT[missingFact].actionLabel}
                </Link>
              </>
            ) : undefined
          }
        />
      ) : null}

      <CalculatedFigures
        offers={offers}
        pending={editor.saving}
        taxYear={taxYear}
        onAdd={editor.addCalculated}
        onEditRateDates={rateDates.open}
        rateDatesOnly={
          source === "rental"
            ? rateDatesOnlyMortgages({ accounts: taxAccounts, records, taxYear })
            : []
        }
      />

      <PageSection
        action={recordCount > 0 ? addButtons : undefined}
        domain="tax"
        icon={List}
        id={`tax-source-records-${source}`}
        title="Records"
      >
        {recordCount > 0 ? (
          <CollapsibleDrawer
            defaultOpen={recordCount <= 8}
            itemCount={recordCount}
            itemNoun={{ one: "record", other: "records" }}
            title={`${label} records for ${taxYear}`}
            variant="quiet"
          >
            <TaxRecordsTable
              caption={`${label} records for ${taxYear}`}
              include={(r) => r.source === source && isRecordActiveInTaxYear(r, taxYear)}
              records={records}
              taxYear={taxYear}
              onAdd={() => editor.openAdd(source, "income")}
              onDelete={editor.requestDelete}
              onEdit={editor.openEdit}
              onViewReceipt={editor.viewReceipt}
            />
          </CollapsibleDrawer>
        ) : (
          <EmptyState
            action={addButtons}
            description="Add income or an expense and it will appear here."
            headingLevel="h3"
            scene="empty-accounts"
            size="sm"
            title={`No records for ${taxYear}`}
          />
        )}
      </PageSection>

      {editor.dialogs}
      {rateDates.dialog}
    </PageBody>
  );
};

export default TaxSourceContainer;
