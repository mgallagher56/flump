import {
  isRecordActiveInTaxYear,
  SELF_ASSESSMENT_SOURCE_ORDER,
  selfAssessmentSourceRows,
} from "@flump/finance-engine";
import type { TaxRecord } from "@flump/finance-engine";
import { Briefcase, Home, Laptop, Layers, PiggyBank } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { IconTile, PageSection } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { SOURCE_OPTIONS } from "../../tax-labels";
import TaxIncomeSectionCard from "../TaxIncomeSectionCard/TaxIncomeSectionCard";
import {
  btlDetails,
  btlIdentity,
  btlMeta,
  btlName,
  btlSourceRow,
  footer,
  list,
} from "./TaxSourcesPanel.styles";

const SOURCE_ICON: Record<(typeof SOURCE_OPTIONS)[number]["value"], IconComponent> = {
  "self-employed": Laptop,
  rental: Home,
  savings: PiggyBank,
  paye: Briefcase,
};

interface BtlSourceAccount {
  id: string;
  name: string;
}

export interface TaxSourcesPanelProps {
  records: Array<TaxRecord>;
  taxYear: string;
  /** The page's one "Add income" menu, shown under the list of sources. */
  action?: ReactNode;
  /** Buy-to-let mortgage accounts, surfaced automatically as a rental income source. */
  btlAccounts?: ReadonlyArray<BtlSourceAccount>;
}

/**
 * "Income sources": one list, a row per source that has records in the tax year (plus any
 * buy-to-let mortgage accounts so they surface automatically even before rental records are
 * added). Rental income is added from the heading's one "Add income" menu, never from the row.
 */
export const TaxSourcesPanel: FC<TaxSourcesPanelProps> = ({
  records,
  taxYear,
  action,
  btlAccounts = [],
}) => {
  const hasRecords = records.some((r) => isRecordActiveInTaxYear(r, taxYear));
  const hasRentalRecords = records.some(
    (r) => r.source === "rental" && isRecordActiveInTaxYear(r, taxYear),
  );
  if (!hasRecords && btlAccounts.length === 0) {
    return null;
  }
  const labels = Object.fromEntries(SOURCE_OPTIONS.map((o) => [o.value, o.label]));
  // With one source outside PAYE, its income less expenses is the strip's "Income after expenses": the
  // row keeps its name and count and leaves the figure to the strip, beside the bill it sets.
  const showTotal = new Set(
    selfAssessmentSourceRows(records, taxYear)
      .filter((row) => row.showTotal)
      .map((row) => row.source),
  );

  return (
    <PageSection
      // The add menu sits under the list, not beside the heading: at phone width a header action
      // squeezed the description to one letter a line (P25).
      description="Your income in this tax year, by where it comes from."
      domain="tax"
      headingId="tax-sources-heading"
      icon={Layers}
      id="tax-sources"
      title="Income sources"
    >
      <ul className={list()}>
        {/* Non-PAYE sources first: they are what the page is for. */}
        {SELF_ASSESSMENT_SOURCE_ORDER.map((source) => (
          <TaxIncomeSectionCard
            key={source}
            icon={SOURCE_ICON[source]}
            records={records}
            selectedTaxYear={taxYear}
            showTotal={showTotal.has(source)}
            source={source}
            title={labels[source] ?? source}
          />
        ))}
        {!hasRentalRecords && btlAccounts.length > 0 ? (
          <li className={btlSourceRow()} data-list-row="" data-source="rental">
            <span className={btlIdentity()}>
              <IconTile domain="tax" icon={Home} />
              <span className={btlDetails()}>
                <span className={btlName()}>{labels.rental ?? "Property and buy-to-let"}</span>
                <span className={btlMeta()}>
                  {`From your ${btlAccounts.length === 1 ? "account" : "accounts"}: ${btlAccounts.map((a) => a.name).join(", ")}`}
                </span>
              </span>
            </span>
          </li>
        ) : null}
      </ul>
      {action ? (
        <div className={footer()} id="tax-sources-action">
          {action}
        </div>
      ) : null}
    </PageSection>
  );
};
