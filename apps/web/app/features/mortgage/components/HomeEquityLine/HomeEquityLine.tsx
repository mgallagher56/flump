import { DETAILS, equityShareSubline } from "@flump/copy/mortgage";
import { estimateHomeEquity } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { homeEquityLineRecipe } from "./HomeEquityLine.styles";

export interface HomeEquityLineProps {
  /** The home value as typed or saved. Nothing shows until it is above 0. */
  homeValue: number | null | undefined;
  /** The user's share of the home when joint, 1 to 100; `null` when held solely. */
  homeSharePercent?: number | null;
  /** What is still owed on the mortgage, as a positive amount. Missing counts as no mortgage. */
  mortgageBalance?: number | null;
  /** The user's share of the mortgage when joint, 1 to 100; `null` when held solely. */
  mortgageSharePercent?: number | null;
  id?: string;
}

/**
 * "Your equity": the home value less the mortgage, worked out by the finance engine
 * (`estimateHomeEquity`), with the home and the mortgage each at the user's own share. Read-only
 * and neutral: a negative figure shows with a minus sign in the normal text colour, with no
 * warning tone.
 */
export const HomeEquityLine: FC<HomeEquityLineProps> = ({
  homeValue,
  homeSharePercent = null,
  mortgageBalance = null,
  mortgageSharePercent = null,
  id = "home-equity-line",
}) => {
  const equity = estimateHomeEquity({
    homeValue,
    homeSharePercent,
    mortgageBalance,
    mortgageSharePercent,
  });
  if (!equity) {
    return null;
  }
  const classes = homeEquityLineRecipe();
  const hasMortgage = typeof mortgageBalance === "number" && mortgageBalance !== 0;
  const subline = equityShareSubline(homeSharePercent, mortgageSharePercent, hasMortgage);
  return (
    <div className={classes.root} data-testid={id} id={id}>
      <div className={classes.row}>
        <span className={classes.label}>{DETAILS.equity}</span>
        <Money className={classes.value} size="md" value={equity.yours} />
      </div>
      {subline ? <p className={classes.subline}>{subline}</p> : null}
    </div>
  );
};
