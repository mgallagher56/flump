import { inPots, OWN_PENSION, PENSION, SUMMARY } from "@flump/copy/pension";
import type { FigureWorking } from "@flump/finance-engine";
import { FigureWorkingGroup, HeroFigure, KpiCard, KpiStrip } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { promptLink } from "./PensionSummary.styles";

export interface PensionSummaryProps {
  /** Saved total across every pot. */
  totalValue: number;
  potsCount: number;
  /** You plus your employer (and any fixed pot payments) each month. `null` when unknown. */
  monthlyTotal: number | null;
  /** True when fixed payments into pots are part of `monthlyTotal`. */
  includesPotPayments?: boolean;
  /**
   * True when a contribution rate has not been set (owner decision 3). The monthly total is then
   * unknown, and the prompt asks for the rates rather than the salary.
   */
  ratesNotSet?: boolean;
  /** Self-employed: only payments into pots go in, so the prompt asks for one of those. */
  paysOwnPension?: boolean;
  /** Opens the add-pot dialog, shown in the hero when there are no pots. */
  onAddPot: () => void;
  /** Engine-built workings for total in pots and going in each month (W5 / G15). */
  workings?: {
    totalValue?: FigureWorking;
    monthlyTotal?: FigureWorking | null;
  };
}

const PROFILE_PATH = "/app/profile#settings-age-and-pay";
/** The page's own "Your pots" section. */
const PENSION_DETAILS_PATH = "/app/pension#pension-details";

const promptTo = (label: string, to: string): ReactNode => (
  <Link className={promptLink} to={to}>
    {label}
  </Link>
);

/**
 * Saved figures only (E16 PR 7, ruling D2): the hero is the saved "Total in your pots" and the one
 * KPI is what goes in each month. Projections (income at retirement) are on the Retirement page
 * (decision RD6). Captions carry no figures.
 */
export const PensionSummary: FC<PensionSummaryProps> = ({
  totalValue,
  potsCount,
  monthlyTotal,
  includesPotPayments = false,
  ratesNotSet = false,
  paysOwnPension = false,
  onAddPot,
  workings,
}) => {
  const hasPots = potsCount > 0;
  const addPot = (
    <button className={promptLink} type="button" onClick={onAddPot}>
      {PENSION.addPot}
    </button>
  );
  const prompt = paysOwnPension
    ? {
        title: OWN_PENSION.paymentsPrompt,
        action: hasPots ? promptTo(OWN_PENSION.goToPots, PENSION_DETAILS_PATH) : addPot,
      }
    : ratesNotSet
      ? {
          title: SUMMARY.ratesPrompt,
          action: promptTo(SUMMARY.addRates, PENSION_DETAILS_PATH),
        }
      : {
          title: SUMMARY.salaryPrompt,
          action: promptTo(SUMMARY.updateDetails, PROFILE_PATH),
        };
  const caption = paysOwnPension
    ? OWN_PENSION.caption
    : includesPotPayments
      ? SUMMARY.captionWithPots
      : SUMMARY.caption;
  return (
    // The hero and KPI workings are one Tab stop; the arrow keys move between them.
    <FigureWorkingGroup label="How your pension figures are worked out">
      <HeroFigure
        emptyAction={addPot}
        emptyPrompt={SUMMARY.heroEmptyPrompt}
        frameValue={(value) => <SharedFigure name="pension-total">{value}</SharedFigure>}
        label={SUMMARY.total}
        subline={inPots(potsCount)}
        saved
        value={hasPots ? totalValue : null}
        valueFormat={{ fractionDigits: 0 }}
        working={workings?.totalValue}
        workingId="pension-total-working"
      />
      <KpiStrip
        emptyPrompt={prompt}
        items={[
          <KpiCard
            emptyAction={
              paysOwnPension || ratesNotSet
                ? prompt.action
                : promptTo("Add your salary", PROFILE_PATH)
            }
            id="pension-monthly-going-in"
            key="monthly"
            label={SUMMARY.goingIn}
            subtext={monthlyTotal === null ? undefined : caption}
            value={monthlyTotal}
            valueFormat={{ fractionDigits: 0 }}
            working={workings?.monthlyTotal ?? undefined}
          />,
        ]}
      />
    </FigureWorkingGroup>
  );
};
