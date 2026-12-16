import type { FigureWorking } from "@flump/finance-engine";
import { Button, KpiCard, KpiStrip, Money } from "@repo/ui";
import type { FC, ReactElement } from "react";
import { Link } from "react-router";
import { kpiFigure, kpiPromptLink } from "./DashboardKpiStrip.styles";

export interface DashboardKpiStripProps {
  /**
   * Left over each month, or with `short` the shortfall as a positive amount. `null` for any
   * figure that is unknown. Only a real zero is shown as £0.
   */
  monthlySurplus: number | null;
  /**
   * The budget is short: the card says "Short each month" over the shortfall with no minus, as
   * Budget's hero (Marc, 16 Dec 2026). The engine's `selectHomeStrip` decides it.
   */
  short?: boolean;
  /**
   * The monthly income in the saved budget when the budget holds income but no spending yet (set
   * up straight after onboarding). The first card then shows this income and asks for spending,
   * instead of a "left over" that would only be income minus nothing. `null` otherwise.
   */
  incomeOnly?: number | null;
  /** Total owed on cards, loans and overdrafts; `null` or 0 when there is none. */
  totalOwed: number | null;
  /** Pension pots total, shown in the second card when there is no debt. */
  pensionPot: number | null;
  /**
   * What the budget's income leaves out (a student loan plan with no published threshold, left
   * out of the linked take-home pay). Said as the first card's caption, never dropped silently.
   */
  leavesOut?: string | null;
  /** Engine-built working for the first strip card (left over, short or income only) (W5 / G15). */
  firstWorking?: FigureWorking | null;
  /** Engine-built working for the second strip card (what you owe or pension pots) (W5 / G15). */
  secondWorking?: FigureWorking | null;
}

/** True when the second card shows the debt total, so the pension card keeps the pot. */
export const stripShowsDebt = (totalOwed: number | null): boolean =>
  totalOwed !== null && totalOwed > 0;

/** One plain caption on every card, so the cards read evenly (R2-4). */
export const LEFT_OVER_CAPTION = "From your budget";
export const OWED_CAPTION = "Cards, loans and overdrafts";
export const PENSION_CAPTION = "From your accounts";

export const INCOME_ONLY_LABEL = "Income in your budget";
export const ADD_SPENDING_PROMPT = "Add your spending to see what is left over each month";

const addLink = (to: string, text: string) => (
  <Button asChild size="sm" variant="ghost">
    <Link to={to}>{text}</Link>
  </Button>
);

/**
 * The dashboard's two supporting figures (E16 P1.5, R2-4 number budget N1 4: the hero, its delta
 * and these two): what is left over each month, and the total owed if there is any debt, otherwise
 * the pension pots. Breathing room belongs to Budget (P6) and net worth is the hero, so neither
 * repeats here. Captions carry no figures. Negative amounts keep the usual colour.
 *
 * With no budget the strip is one prompt. With a budget but no pension or debt, the strip holds the
 * one known figure: a second card reading "Not set" would be half the strip (P3.2).
 */
export const DashboardKpiStrip: FC<DashboardKpiStripProps> = ({
  monthlySurplus,
  short = false,
  incomeOnly = null,
  totalOwed,
  pensionPot,
  leavesOut = null,
  firstWorking = null,
  secondWorking = null,
}) => {
  const showDebt = stripShowsDebt(totalOwed);

  const leftOver =
    incomeOnly !== null ? (
      <KpiCard
        id="home-budget-income"
        key="income"
        label={INCOME_ONLY_LABEL}
        subtext={
          <>
            <Link className={kpiPromptLink()} id="dashboard-add-spending" to="/app/budget">
              {ADD_SPENDING_PROMPT}
            </Link>
            {leavesOut ? ` ${leavesOut}` : null}
          </>
        }
        unset={false}
        value={
          <span className={kpiFigure()} data-figure="budget.income">
            <Money fractionDigits={0} size="kpi" value={incomeOnly} />
          </span>
        }
        working={firstWorking ?? undefined}
      />
    ) : (
      <KpiCard
        emptyAction={monthlySurplus === null ? addLink("/app/budget", "Add your budget") : null}
        id="home-left-over"
        key="left-over"
        label={short ? "Short each month" : "Left over each month"}
        subtext={monthlySurplus === null ? undefined : (leavesOut ?? LEFT_OVER_CAPTION)}
        unset={monthlySurplus === null}
        value={
          monthlySurplus === null ? null : (
            // The shown shortfall is positive: the sign says it is short, as Budget's hero does,
            // so a check of the figure against the signed surplus reads it right.
            <span
              className={kpiFigure()}
              data-figure="budget.surplus"
              data-figure-sign={short ? "-1" : "1"}
            >
              <Money fractionDigits={0} size="kpi" value={monthlySurplus} />
            </span>
          )
        }
        working={monthlySurplus === null ? undefined : (firstWorking ?? undefined)}
      />
    );

  const second: ReactElement | null = showDebt ? (
    <KpiCard
      id="home-what-you-owe"
      key="owed"
      label="What you owe"
      subtext={OWED_CAPTION}
      unset={false}
      value={
        <span className={kpiFigure()} data-figure="debt.total">
          <Money fractionDigits={0} size="kpi" value={totalOwed} />
        </span>
      }
      working={secondWorking ?? undefined}
    />
  ) : pensionPot === null ? null : (
    <KpiCard
      id="home-pension-pots"
      key="pension"
      label="Pension pots"
      subtext={PENSION_CAPTION}
      unset={false}
      value={
        <span className={kpiFigure()}>
          <Money fractionDigits={0} size="kpi" value={pensionPot} />
        </span>
      }
      working={secondWorking ?? undefined}
    />
  );

  return (
    <KpiStrip
      emptyPrompt={{
        title: "Add your budget to see what is left over each month",
        action: addLink("/app/budget", "Add your budget"),
        id: "dashboard-kpi-prompt",
      }}
      items={second ? [leftOver, second] : [leftOver]}
    />
  );
};
