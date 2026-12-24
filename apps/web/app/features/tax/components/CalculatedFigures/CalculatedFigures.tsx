import {
  CALCULATED_FIGURES,
  calculatedFigureAmount,
  calculatedFigureLabel,
  calculatedFigureLines,
  forAccount,
  rateDatesLabel,
  rateDatesOnlyLine,
} from "@flump/copy/calculatedFigures";
import type {
  CalculatedInterestOffer,
  RateDatesOnly,
  RateDatesTarget,
} from "@flump/finance-engine";
import { CalendarDays, Calculator, House, PiggyBank, Plus } from "@flump/icons/web";
import { Button, Card, Icon, IconTile, PageSection, VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import {
  accountName,
  actions,
  body,
  card,
  figure,
  figureLabel,
  header,
  line,
  lines,
  list,
  share,
  title,
} from "./CalculatedFigures.styles";

export interface CalculatedFiguresProps {
  /** The figures to offer, from `calculatedInterestOffers`. Nothing is drawn when empty. */
  offers: ReadonlyArray<CalculatedInterestOffer>;
  taxYear: string;
  /** Adds the figure as a record linked to its account. */
  onAdd: (offer: CalculatedInterestOffer) => void;
  /** True while a save is on its way: the buttons wait. */
  pending?: boolean;
  /**
   * Opens a mortgage's rate dates (owner, 20 Dec 2026), so the estimate can follow a rate change
   * during the year. No button when left out.
   */
  onEditRateDates?: (target: RateDatesTarget) => void;
  /**
   * Buy-to-let mortgages with no estimate card this year (`rateDatesOnlyMortgages`): each gets a
   * plain card saying why, with its rate dates button, so the dates stay reachable. Drawn only
   * with `onEditRateDates`.
   */
  rateDatesOnly?: ReadonlyArray<RateDatesOnly>;
}

/** Opens a mortgage's rate dates: "Edit" once any are saved, "Set" before. */
const RateDatesButton: FC<{
  target: RateDatesTarget;
  pending: boolean;
  onEditRateDates: (target: RateDatesTarget) => void;
}> = ({ target, pending, onEditRateDates }) => {
  const label = rateDatesLabel(target);
  return (
    <Button
      aria-label={forAccount(label, target.accountName)}
      disabled={pending}
      size="sm"
      type="button"
      variant="ghost"
      onClick={() => onEditRateDates(target)}
    >
      <Icon icon={CalendarDays} size="sm" />
      {label}
    </Button>
  );
};

/**
 * "Calculated" interest figures for the user to confirm into a record (owner decision 5): one
 * card per buy-to-let mortgage or taxable savings account, with what the estimate rests on and
 * its limits. Nothing counts towards the estimate until the user adds it.
 */
export const CalculatedFigures: FC<CalculatedFiguresProps> = ({
  offers,
  taxYear,
  onAdd,
  pending = false,
  onEditRateDates,
  rateDatesOnly = [],
}) => {
  const dateCards = onEditRateDates ? rateDatesOnly : [];
  if (offers.length === 0 && dateCards.length === 0) {
    return null;
  }
  return (
    <PageSection
      description={CALCULATED_FIGURES.description}
      domain="tax"
      headingId="calculated-figures-heading"
      icon={Calculator}
      id="calculated-figures"
      title={CALCULATED_FIGURES.title}
    >
      <ul className={list()}>
        {offers.map((offer) => {
          const mortgage = offer.kind === "mortgage_interest";
          const testId = `calculated-figure-${offer.accountId}`;
          const estimateLineId = `${testId}-estimate`;
          return (
            <li key={`${offer.kind}-${offer.accountId}`}>
              <Card
                as="article"
                className={card({ area: mortgage ? "mortgage" : "savings" })}
                data-testid={testId}
                grain="figure"
                id={testId}
                padding="lg"
              >
                <div className={body()}>
                  {/* The account, beside its area's seal: the mortgage's teal, savings' sage. */}
                  <div className={header()}>
                    <IconTile
                      domain={mortgage ? "mortgage" : "savings"}
                      icon={mortgage ? House : PiggyBank}
                      size={32}
                    />
                    <p className={accountName()}>{offer.accountName}</p>
                  </div>
                  {/* The figure card pattern: a muted label over the large figure. The heading
                      reads as one sentence ("...for 2026/27: £6,750.00"); the colon is for
                      screen readers, as the figure sits on its own line. */}
                  <h3 className={title()}>
                    <span className={figureLabel()}>
                      {calculatedFigureLabel(offer.kind, taxYear)}
                      <VisuallyHidden>: </VisuallyHidden>
                    </span>
                    <span className={figure()}>
                      {calculatedFigureAmount(offer)}
                      {!mortgage && offer.sharePercent < 100 ? (
                        <span className={share()}> {CALCULATED_FIGURES.yourShare}</span>
                      ) : null}
                    </span>
                  </h3>
                  <div className={lines()}>
                    {calculatedFigureLines(offer).map((words, i) => (
                      <p key={words} className={line()} id={i === 0 ? estimateLineId : undefined}>
                        {words}
                      </p>
                    ))}
                  </div>
                  <div className={actions()}>
                    <Button
                      aria-describedby={estimateLineId}
                      aria-label={forAccount(CALCULATED_FIGURES.add, offer.accountName)}
                      disabled={pending}
                      size="sm"
                      type="button"
                      variant="secondary"
                      onClick={() => onAdd(offer)}
                    >
                      <Icon icon={Plus} size="sm" />
                      {CALCULATED_FIGURES.add}
                    </Button>
                    {mortgage && onEditRateDates && !offer.closed ? (
                      <RateDatesButton
                        pending={pending}
                        target={offer}
                        onEditRateDates={onEditRateDates}
                      />
                    ) : null}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
        {onEditRateDates
          ? dateCards.map((target) => {
              const testId = `rate-dates-${target.accountId}`;
              return (
                <li key={testId}>
                  <Card
                    as="article"
                    className={card({ area: "mortgage" })}
                    data-testid={testId}
                    grain="figure"
                    id={testId}
                    padding="lg"
                  >
                    <div className={body()}>
                      <div className={header()}>
                        <IconTile domain="mortgage" icon={House} size={32} />
                        <h3 className={accountName()}>{target.accountName}</h3>
                      </div>
                      <p className={line()}>{rateDatesOnlyLine(target.reason, taxYear)}</p>
                      <div className={actions()}>
                        <RateDatesButton
                          pending={pending}
                          target={target}
                          onEditRateDates={onEditRateDates}
                        />
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })
          : null}
      </ul>
    </PageSection>
  );
};
