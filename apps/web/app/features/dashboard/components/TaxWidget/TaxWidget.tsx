import { HOME_CARD, taxCardWords } from "@flump/copy/homeCards";
import type { HomeCardLink } from "@flump/copy/homeCards";
import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { UnverifiedEstimateBadge } from "~/features/tax/components/UnverifiedEstimateBadge/UnverifiedEstimateBadge";
import { SALARY_SETTINGS_PATH, sourcePagePath } from "~/features/tax/tax-paths";
import { SECTION_COLOURS } from "../../sectionColours";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";
import { taxFigure } from "./TaxWidget.styles";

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
export const TAX_DUE_LABEL = HOME_CARD.tax.label;

/** True when the card shows a tax figure, an estimate under the page's projection notice. */
export const taxCardShowsEstimate = (data: TaxWidgetProps["data"] | null | undefined): boolean =>
  typeof data?.estimatedTaxDue === "number" && Number.isFinite(data.estimatedTaxDue);

const linkPath = (to: HomeCardLink): string =>
  to === "addSalary"
    ? SALARY_SETTINGS_PATH
    : to === "addSelfEmployed"
      ? sourcePagePath("self-employed")
      : "/app/self-assessment";

/**
 * The Self Assessment section card: the estimated tax due on income not taxed through PAYE, with
 * the standard "Unverified estimate" badge beside the figure. The badge is a button that opens the
 * full fixed sentence in a small popover, on this card (Marc, 20 Dec 2026, H3).
 */
export const TaxWidget: FC<TaxWidgetProps> = ({ data }) => {
  const known = taxCardShowsEstimate(data);
  const { line, link } = taxCardWords({
    known,
    notes: data.estimatedTaxDueNotes ?? [],
    notice: data.estimatedTaxDueNotice ?? null,
    missing: data.estimatedTaxDueMissing ?? [],
    hasRecords: data.recordsCount > 0,
  });
  return (
    <WidgetCard
      colour={SECTION_COLOURS.tax}
      figure={
        known ? (
          <span className={taxFigure()}>
            <span data-figure="tax.estimatedDue">
              <SharedFigure name="tax-due">
                <Money fractionDigits={0} size="lg" value={data.estimatedTaxDue} />
              </SharedFigure>
            </span>
            {/* The badge opens the full fixed sentence, so it is plain which figure it is about
                (Marc, 20 Dec 2026, H3). The words are the fixed wording, unchanged. */}
            <UnverifiedEstimateBadge figureAside id="tax-unverified" />
          </span>
        ) : null
      }
      icon={WIDGET_ICONS.tax}
      id="tax"
      label={TAX_DUE_LABEL}
      line={line}
      link={{ to: linkPath(link.to), label: link.label }}
      title={HOME_CARD.tax.title}
      working={known ? (data.working ?? null) : null}
    />
  );
};
