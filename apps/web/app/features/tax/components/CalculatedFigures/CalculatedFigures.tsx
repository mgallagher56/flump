import { CalendarDays, Calculator, House, PiggyBank, Plus } from "@flump/icons/web";
import { Button, Card, Icon, IconTile, PageSection, VisuallyHidden } from "@repo/ui";
import type { FC } from "react";
import type { CalculatedInterestOffer } from "../../linkedAccounts";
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
  onEditRateDates?: (offer: CalculatedInterestOffer) => void;
}

const money = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rate = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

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
}) => {
  if (offers.length === 0) {
    return null;
  }
  return (
    <PageSection
      description="Worked out from your accounts. Check each one before you add it."
      domain="tax"
      headingId="calculated-figures-heading"
      icon={Calculator}
      id="calculated-figures"
      title="Figures to check"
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
                      {mortgage
                        ? `Estimated mortgage interest for ${taxYear}`
                        : `Estimated savings interest for ${taxYear}`}
                      <VisuallyHidden>: </VisuallyHidden>
                    </span>
                    <span className={figure()}>
                      {money.format(offer.amount)}
                      {!mortgage && offer.sharePercent < 100 ? (
                        <span className={share()}> (your share)</span>
                      ) : null}
                    </span>
                  </h3>
                  <div className={lines()}>
                    {mortgage ? (
                      <>
                        <p className={line()} id={estimateLineId}>
                          {offer.usesRatePeriods
                            ? "An estimate from this mortgage's monthly balances and the rates you set for each date range. Check it against your lender's yearly statement."
                            : `An estimate from this mortgage's monthly balances and its ${rate.format(offer.ratePct)}% rate. Check it against your lender's yearly statement.`}
                        </p>
                        <p className={line()}>
                          {offer.usesRatePeriods
                            ? "Only interest on borrowing for the let property counts towards this estimate."
                            : "Only interest on borrowing for the let property counts towards this estimate. If the rate changed during the year, set the dates of each rate."}
                        </p>
                      </>
                    ) : (
                      <p className={line()} id={estimateLineId}>
                        {`An estimate from this account's monthly balances and its ${rate.format(offer.ratePct)}% rate. Interest paid once a year may count in a different tax year.`}
                      </p>
                    )}
                  </div>
                  <div className={actions()}>
                    <Button
                      aria-describedby={estimateLineId}
                      aria-label={`Add this estimate as a record: ${offer.accountName}`}
                      disabled={pending}
                      size="sm"
                      type="button"
                      variant="secondary"
                      onClick={() => onAdd(offer)}
                    >
                      <Icon icon={Plus} size="sm" />
                      Add this estimate as a record
                    </Button>
                    {mortgage && onEditRateDates ? (
                      <Button
                        aria-label={`${offer.usesRatePeriods ? "Edit rate dates" : "Set rate dates"}: ${offer.accountName}`}
                        disabled={pending}
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => onEditRateDates(offer)}
                      >
                        <Icon icon={CalendarDays} size="sm" />
                        {offer.usesRatePeriods ? "Edit rate dates" : "Set rate dates"}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
};
