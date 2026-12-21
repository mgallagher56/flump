import {
  assumedReturnLine,
  assumesPaidIn,
  formatReturn,
  overallLabel,
  RETURNS,
  unreliableSentence,
  yearLabel,
} from "@flump/copy/savings";
import { estimateRecordedReturn, INVESTMENT_RISK_NOTICE } from "@flump/finance-engine";
import type { RecordedBalance } from "@flump/finance-engine";
import { useMemo } from "react";
import type { FC } from "react";
import {
  recordedReturnAssumption,
  recordedReturnFigure,
  recordedReturnHeading,
  recordedReturnList,
  recordedReturnNote,
  recordedReturnRoot,
  recordedReturnRow,
  recordedReturnTerm,
  recordedReturnWrap,
} from "./RecordedReturn.styles";

interface RecordedReturnProps {
  /** Recorded monthly balances (any order). Leave out any month that is not recorded yet. */
  balances: ReadonlyArray<RecordedBalance>;
  /** The account's monthly contribution setting, assumed paid in every month. */
  monthlyContribution?: number | null;
  /**
   * The user's own "Estimated annual return" (5 means 5%). When set it shows as its own line
   * below the recorded block, outside it, never in a row beside the recorded figures.
   */
  assumedAnnualReturn?: number | null;
  /** Heading text; defaults to `RETURNS.heading`. */
  heading?: string;
  /** Unique per page: used for the heading id. */
  id: string;
  headingLevel?: "h2" | "h3" | "h4";
}

/**
 * The return an investment account made, estimated from its recorded monthly balances (owner item
 * 10b): one figure per calendar year and one overall, worked out by `estimateRecordedReturn` in
 * the finance engine. A past figure, never a prediction, in its own labelled block with its own
 * notes and the standard investment line. The user's own assumed return, when set, is a separate
 * line outside that block, never in the same row or list, so the two are not compared by placement.
 * A fall shows with a minus sign in the usual text colour. Records that cannot give a reliable
 * figure (a contribution the balances do not show, or a month beyond the plausible bound) say why.
 */
const RecordedReturn: FC<RecordedReturnProps> = ({
  balances,
  monthlyContribution,
  assumedAnnualReturn,
  heading = RETURNS.heading,
  id,
  headingLevel = "h3",
}) => {
  const result = useMemo(
    () => estimateRecordedReturn({ balances, monthlyContribution }),
    [balances, monthlyContribution],
  );
  const Heading = headingLevel;
  const headingId = `${id}-heading`;
  const hasAssumption =
    typeof assumedAnnualReturn === "number" && Number.isFinite(assumedAnnualReturn);

  return (
    <div className={recordedReturnWrap()}>
      <section
        aria-labelledby={headingId}
        className={recordedReturnRoot()}
        data-testid={id}
        id={id}
      >
        <Heading className={recordedReturnHeading()} id={headingId}>
          {heading}
        </Heading>
        {result.status === "not-enough-history" ? (
          <p className={recordedReturnNote()}>{RETURNS.notEnough}</p>
        ) : result.status === "unreliable" ? (
          <p className={recordedReturnNote()}>{unreliableSentence(result)}</p>
        ) : (
          <>
            <dl className={recordedReturnList()}>
              {result.years.map((y) => (
                <div className={recordedReturnRow()} key={y.year}>
                  <dt className={recordedReturnTerm()}>{yearLabel(y.year, y.months)}</dt>
                  <dd className={recordedReturnFigure()}>{formatReturn(y.return)}</dd>
                </div>
              ))}
              <div className={recordedReturnRow({ emphasis: true })}>
                <dt className={recordedReturnTerm()}>
                  {overallLabel(result.overall.months, result.overall.annualised)}
                </dt>
                <dd className={recordedReturnFigure()}>{formatReturn(result.overall.return)}</dd>
              </div>
            </dl>
            <p className={recordedReturnNote()}>{assumesPaidIn(result.monthlyContribution)}</p>
            <p className={recordedReturnNote()}>{INVESTMENT_RISK_NOTICE}</p>
          </>
        )}
      </section>
      {hasAssumption ? (
        <p className={recordedReturnAssumption()}>{assumedReturnLine(assumedAnnualReturn)}</p>
      ) : null}
    </div>
  );
};

export default RecordedReturn;
