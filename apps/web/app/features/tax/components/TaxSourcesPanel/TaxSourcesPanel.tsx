import { SOURCES } from "@flump/copy/selfAssessment";
import {
  isRecordActiveInTaxYear,
  SELF_ASSESSMENT_SOURCE_ORDER,
  selfAssessmentSourceRows,
} from "@flump/finance-engine";
import type { TaxRecord } from "@flump/finance-engine";
import { Home } from "@flump/icons/web";
import { IconTile, VisuallyHidden } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { SOURCE_ICON, SOURCE_OPTIONS } from "../../tax-labels";
import TaxIncomeSectionCard from "../TaxIncomeSectionCard/TaxIncomeSectionCard";
import {
  btlDetails,
  btlIdentity,
  btlMeta,
  btlName,
  btlSourceRow,
  footer,
  list,
  root,
} from "./TaxSourcesPanel.styles";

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
 * The income sources: one list, a row per source that has records in the tax year (plus any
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
  const rows = selfAssessmentSourceRows(records, taxYear);
  // A year with only pension payments has no source to list, so only the menu shows.
  if (rows.length === 0 && btlAccounts.length === 0) {
    return action ? <div id="tax-sources-action">{action}</div> : null;
  }
  const showTotal = new Set(rows.filter((row) => row.showTotal).map((row) => row.source));

  return (
    // No visible heading or intro (Marc, 20 Dec 2026, A10): the rows name their sources. The
    // heading stays for assistive technology, so the list is still a named region.
    <section
      aria-labelledby="tax-sources-heading"
      className={root()}
      data-testid="tax-sources"
      id="tax-sources"
    >
      <VisuallyHidden as="h2" id="tax-sources-heading">
        {SOURCES.title}
      </VisuallyHidden>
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
    </section>
  );
};
