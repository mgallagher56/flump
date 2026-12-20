import type { FigureWorking } from "@flump/finance-engine";
import { Info } from "@flump/icons/web";
import { DELTA_PANEL_COPY, Icon, Money, Popover, StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { sourcePagePath } from "~/features/tax/source-pages";
import {
  addableEstimateFact,
  ESTIMATE_MISSING_PROMPT,
  SALARY_SETTINGS_PATH,
} from "~/features/tax/tax-labels";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";
import { taxBadgeButton, taxFigure, taxNoticeText } from "./TaxWidget.styles";

export interface TaxWidgetProps {
  data: {
    /**
     * The engine's self assessment estimate (tax on income outside PAYE) for the year; `null`
     * when there is no such income to estimate. Never an invented figure.
     */
    estimatedTaxDue: number | null;
    /** The facts an unknown estimate is missing (the selector's `missing`). */
    estimatedTaxDueMissing?: ReadonlyArray<string>;
    /** The estimate's assumption notes from the engine, if any. */
    estimatedTaxDueNotes?: ReadonlyArray<string>;
    /**
     * The engine's line when the estimate is refused because the year's rates for this person
     * are not published (Scottish 2027/28). Shown in place of the figure, never £0.
     */
    estimatedTaxDueNotice?: string | null;
    recordsCount: number;
    working?: FigureWorking | null;
  };
}

/** The label on the tax figure. The "Unverified estimate" badge sits beside the figure (ruling 3). */
export const TAX_DUE_LABEL = "Tax due this tax year";

/** True when the card shows a tax figure, an estimate under the page's projection notice. */
export const taxCardShowsEstimate = (data: TaxWidgetProps["data"] | null | undefined): boolean =>
  typeof data?.estimatedTaxDue === "number" && Number.isFinite(data.estimatedTaxDue);

/**
 * The Self Assessment section card: the estimated tax due on income not taxed through PAYE, with
 * the standard "Unverified estimate" badge beside the figure. The badge is a button that opens the
 * full fixed sentence in a small popover, on this card (Marc, 20 Dec 2026, H3).
 */
export const TaxWidget: FC<TaxWidgetProps> = ({ data }) => {
  const known = taxCardShowsEstimate(data);
  // An unknown estimate that needs a fact the person can add says which one (PR 785 review).
  const refusal = known ? null : (data.estimatedTaxDueNotice ?? null);
  const missing = known || refusal ? null : addableEstimateFact(data.estimatedTaxDueMissing);
  const notes = known ? (data.estimatedTaxDueNotes ?? []) : [];
  return (
    <WidgetCard
      figure={
        known ? (
          <span className={taxFigure()}>
            <span data-figure="tax.estimatedDue">
              <Money fractionDigits={0} size="lg" value={data.estimatedTaxDue} />
            </span>
            {/* The badge opens the full fixed sentence, so it is plain which figure it is about
                (Marc, 20 Dec 2026, H3). The words are the fixed wording, unchanged. */}
            <Popover
              aria-label={DELTA_PANEL_COPY.unverifiedBadge}
              id="tax-unverified-notice"
              size="sm"
              trigger={
                <button
                  className={taxBadgeButton()}
                  data-figure-aside=""
                  data-testid="tax-unverified-badge"
                  id="tax-unverified-badge"
                  type="button"
                >
                  <StatusBadge icon={<Icon icon={Info} size="sm" />} size="sm" variant="neutral">
                    {DELTA_PANEL_COPY.unverifiedBadge}
                  </StatusBadge>
                </button>
              }
            >
              <p className={taxNoticeText()}>{DELTA_PANEL_COPY.unverifiedBanner}</p>
            </Popover>
          </span>
        ) : null
      }
      icon={WIDGET_ICONS.tax}
      id="tax"
      label={TAX_DUE_LABEL}
      line={
        known
          ? ["Tax on income not taxed through PAYE.", ...notes].join(" ")
          : refusal
            ? refusal
            : missing
              ? ESTIMATE_MISSING_PROMPT[missing].prompt
              : "Shown once you add income not taxed through PAYE."
      }
      link={
        missing
          ? {
              to:
                missing === "annualSalary" ? SALARY_SETTINGS_PATH : sourcePagePath("self-employed"),
              label: ESTIMATE_MISSING_PROMPT[missing].actionLabel,
            }
          : data.recordsCount === 0
            ? { to: "/app/self-assessment", label: "Add income" }
            : { to: "/app/self-assessment", label: "Open tax records" }
      }
      title="Self Assessment"
      working={known ? (data.working ?? null) : null}
    />
  );
};
