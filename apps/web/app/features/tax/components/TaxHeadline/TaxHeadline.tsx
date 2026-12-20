import { allowancesUsed, selfAssessmentHeadline } from "@flump/finance-engine";
import type { TaxCalculationResult } from "@flump/finance-engine";
import {
  Button,
  DELTA_PANEL_COPY,
  formatDate,
  HeroFigure,
  KpiCard,
  KpiStrip,
  kpiMoney,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { actions, date, root } from "./TaxHeadline.styles";

export interface TaxHeadlineProps {
  taxYear: string;
  /** The engine's estimate for the year; undefined when there is none to show. */
  result: TaxCalculationResult | undefined;
  /** The page's "Add income" control, offered when the year has no income outside PAYE. */
  emptyAction?: ReactNode;
  /** Opens the add dialog for an expense; offered on the after-expenses card when none are recorded. */
  onAddExpense?: () => void;
  /**
   * When the year has income outside PAYE but the estimate cannot be worked out (a fact it
   * depends on is not set): one prompt naming what to add, and one action. The hero shows
   * "Not set", never a figure from a stand-in £0.
   */
  unknownPrompt?: string;
  unknownAction?: ReactNode;
  /**
   * Opens "How the estimate is worked out" (the page's dialog). The bill's info button opens it,
   * and while the estimate is unknown a button beside the prompt does, so the salary can be typed
   * there (Marc, 20 Dec 2026, A9).
   */
  onOpenWorkings?: () => void;
}

/** The workings button and the dialog it opens share one name. */
export const WORKINGS_TITLE = "How the estimate is worked out";

/** "2026/27 Self Assessment bill due": the KPI names the bill and its tax year (A3). */
const billDueLabel = (taxYear: string): string => `${taxYear} Self Assessment bill due`;

/**
 * One plain line when the engine used a trading or property allowance in place of the recorded
 * costs (the engine's `allowancesUsed`; nothing is worked out here).
 */
export const allowanceLine = (
  result: Pick<TaxCalculationResult, "tradingAllowanceUsed" | "propertyAllowanceUsed"> | undefined,
): string | null => {
  const { trading, property } = allowancesUsed(result);
  if (trading && property) {
    return "The estimate uses the trading and property allowances, which are more than the expenses you recorded.";
  }
  if (trading) {
    return "The estimate uses the trading allowance, which is more than the expenses you recorded.";
  }
  if (property) {
    return "The estimate uses the property allowance, which is more than the expenses you recorded.";
  }
  return null;
};

/**
 * The first view of the page. The hero holds the answer the page exists to give: the estimated
 * bill, labelled "Unverified estimate" inside the hero (owner ruling 2026-11-15, which replaces
 * copy audit ruling 7 and coordinator D2 for calculator-style pages). The strip is the income
 * outside PAYE before costs and after costs, as the engine taxes them (`incomeOutsidePaye`), and the date the bill is due: a strip of three, never two, so the first view holds four
 * figures. The tax year is in the year control beside the heading. With no costs the card says so
 * and offers to add one. With nothing added the hero asks for income and no strip is drawn, so no
 * £0 appears.
 */
export const TaxHeadline: FC<TaxHeadlineProps> = ({
  taxYear,
  result,
  emptyAction,
  onAddExpense,
  unknownPrompt,
  unknownAction,
  onOpenWorkings,
}) => {
  // The engine's figures, as the estimate taxes them: rent at the person's share, ISA interest
  // left out (SA-9), each rounded to the pound. Never a sum of the records here.
  const headline = selfAssessmentHeadline(result, taxYear);
  const hasIncome = headline.hasIncome;
  // Income outside PAYE, but a fact the estimate depends on is not set.
  const unknown = result === undefined && unknownPrompt !== undefined;
  const allowance = allowanceLine(result);
  const workingsButton = onOpenWorkings ? (
    <Button aria-haspopup="dialog" size="sm" variant="outline" onClick={onOpenWorkings}>
      {WORKINGS_TITLE}
    </Button>
  ) : null;

  return (
    <section aria-label="Summary" className={root()}>
      <HeroFigure
        emptyAction={
          unknown ? (
            workingsButton && unknownAction ? (
              <span className={actions()}>
                {unknownAction}
                {workingsButton}
              </span>
            ) : (
              (unknownAction ?? workingsButton ?? undefined)
            )
          ) : (
            emptyAction
          )
        }
        emptyPrompt={
          unknown
            ? unknownPrompt
            : "Add income outside PAYE, such as self-employment or rent, to see an estimated tax bill."
        }
        estimateLabel={DELTA_PANEL_COPY.unverifiedBadge}
        explainOpens={
          onOpenWorkings ? { label: WORKINGS_TITLE, onOpen: onOpenWorkings } : undefined
        }
        label="Estimated bill"
        // The allowance changes this figure, so the line about it sits here.
        subline={
          hasIncome ? (allowance ?? "Income Tax and National Insurance on this income") : undefined
        }
        value={hasIncome ? headline.bill : undefined}
        valueFormat={{ fractionDigits: 0 }}
      />
      {hasIncome ? (
        <KpiStrip columns={3}>
          <KpiCard
            label="Income outside PAYE"
            value={headline.income}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            emptyAction={
              onAddExpense ? (
                <Button size="sm" type="button" variant="link" onClick={onAddExpense}>
                  Add an expense
                </Button>
              ) : undefined
            }
            label="Income after expenses"
            // With no expenses recorded the figure would repeat the first card, so the card says so instead.
            notSetLabel="No expenses recorded"
            value={headline.incomeAfterExpenses}
            valueFormat={{ fractionDigits: 0 }}
          />
          <KpiCard
            label={billDueLabel(taxYear)}
            value={<span className={cx(kpiMoney(), date())}>{formatDate(headline.billDue)}</span>}
          />
        </KpiStrip>
      ) : null}
    </section>
  );
};
