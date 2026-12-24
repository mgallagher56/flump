import { ALLOWANCE_COMPARISON, allowanceComparisonWords } from "@flump/copy/allowanceComparison";
import type { AllowanceComparison as AllowanceComparisonResult } from "@flump/finance-engine";
import { Scale } from "@flump/icons/web";
import { CollapsibleDrawer, CollapsibleSection, Money, VisuallyHidden } from "@repo/ui";
import type { FC, ReactNode } from "react";
import {
  exclusions,
  figure,
  figureLabel,
  figureNote,
  figures,
  figureValue,
  line,
  lines,
  root,
  sourceLink,
} from "./AllowanceComparison.styles";

export interface AllowanceComparisonProps {
  /** The engine's comparison for one source and tax year (`compareExpensesWithAllowance`). */
  comparison: AllowanceComparisonResult;
  /**
   * The allowance the page's estimate used for this source: the calculation's
   * `tradingAllowanceUsed` or `propertyAllowanceUsed`, so the words match the estimate. null when
   * the estimate cannot be worked out (a fact it depends on is not set).
   */
  allowanceUsedInEstimate: number | null;
  /** Said in place of which deduction the estimate uses, when it cannot be worked out. */
  unknownEstimate?: ReactNode;
  /** Rental: the person's share of the property, 0 to 100. */
  ownershipSharePct?: number;
  /**
   * Rental: the calculation's `propertyRoutesTie`. When both routes give the same total tax the
   * estimate keeps the recorded expenses, and the words say the total is the same either way.
   */
  routesTie?: boolean;
  /** The page's one notice about the estimate, last in the section (the source page's). */
  notice?: ReactNode;
}

/**
 * The expenses recorded for a self-employed or rental source beside the trading or property
 * allowance for the year, side by side and neutrally. It says which is larger and which one the
 * estimate uses, that the allowance replaces expenses, and who cannot use it. Guidance only: it
 * never says which to claim.
 */
export const AllowanceComparison: FC<AllowanceComparisonProps> = ({
  comparison,
  allowanceUsedInEstimate,
  ownershipSharePct,
  routesTie = false,
  unknownEstimate,
  notice,
}) => {
  const rental = comparison.source === "rental";
  const words = allowanceComparisonWords({
    comparison,
    allowanceUsedInEstimate,
    ownershipSharePct,
    routesTie,
  });
  const promptShown = allowanceUsedInEstimate === null && unknownEstimate !== undefined;

  return (
    // Supplementary to the page's figures (Marc, 10 Dec 2026: collapsible sections on the source
    // pages): closed by default, remembered per device. Closed, it keeps its one-line rule as the
    // summary: no figure, as the share and mortgage interest caveats that explain these figures
    // are inside. While the estimate is unknown the section holds the only prompt that says what
    // is missing, so it is held open (`open`, over any remembered choice).
    <CollapsibleSection
      description={words.rule}
      domain="tax"
      icon={Scale}
      id={`allowance-${comparison.source}`}
      open={promptShown ? true : undefined}
      persistKey={rental ? "tax.property-allowance" : "tax.trading-allowance"}
      summary={words.rule}
      title={words.title}
    >
      <div className={root()}>
        <dl className={figures()}>
          <div className={figure()}>
            <dt className={figureLabel()}>{ALLOWANCE_COMPARISON.recorded}</dt>
            <dd className={figureValue()}>
              <Money fractionDigits={0} size="lg" value={comparison.recordedExpenses} />
            </dd>
          </div>
          <div className={figure()}>
            <dt className={figureLabel()}>{words.allowance}</dt>
            <dd className={figureValue()}>
              <Money fractionDigits={0} size="lg" value={comparison.usableAllowance} />
            </dd>
            {words.limited ? (
              <dd className={figureNote()}>
                {ALLOWANCE_COMPARISON.limitedTo}{" "}
                <Money fractionDigits={0} size="sm" value={comparison.allowance} />
              </dd>
            ) : null}
          </div>
        </dl>

        <div className={lines()}>
          {words.share ? <p className={line()}>{words.share}</p> : null}
          <p className={line()}>{words.comparison}</p>
          {allowanceUsedInEstimate === null && unknownEstimate ? (
            <p className={line()}>{unknownEstimate}</p>
          ) : null}
          {words.rest.map((sentence) => (
            <p key={sentence} className={line()}>
              {sentence}
            </p>
          ))}
        </div>

        <CollapsibleDrawer title={words.whoCannot} variant="quiet">
          <ul className={exclusions()}>
            {words.exclusions.map((who) => (
              <li key={who}>{who}</li>
            ))}
          </ul>
        </CollapsibleDrawer>

        <a
          className={sourceLink()}
          href={comparison.sourceUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          {ALLOWANCE_COMPARISON.sourceLink}
          <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
        </a>
        {notice}
      </div>
    </CollapsibleSection>
  );
};
