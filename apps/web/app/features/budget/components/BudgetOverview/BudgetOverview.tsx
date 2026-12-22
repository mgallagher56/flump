import { isFigureKnown, selectBudgetOverview } from "@flump/finance-engine";
import type { FinancialPicture } from "@flump/finance-engine";
import { HeroFigure, KpiCard, KpiStrip } from "@repo/ui";
import type { KpiStripItems } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import type { BudgetEntry } from "~/types/budget";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { figure, inlineLink, overviewRoot } from "./BudgetOverview.styles";

export interface BudgetOverviewProps {
  entries: Array<BudgetEntry>;
  /**
   * The engine's figures for these entries (built by the container with the same function the
   * loaders use). The overview never adds rows up itself (E23 section 2). Saved data only: no
   * scenario input ever reaches these figures.
   */
  picture?: Pick<FinancialPicture, "budget" | "safeToSpend"> &
    Partial<Pick<FinancialPicture, "budgetRows" | "takeHome">>;
}

/**
 * The budget page's first view (E16 R2-6): one headline, "Left over", then 2 supporting figures
 * that explain it: money in (income is not a spending category, so it shows here and nowhere else)
 * and going out (spending only), plus "Saved" when the budget has savings rows (owner, 21 Dec 2026:
 * savings are not spending, so they show as their own figure). At most 4 figures (N1 4). A budget
 * with no savings shows no £0 "Saved" card. Safe to spend is not shown here: one card held two
 * monthly figures with two info buttons, which read as the same thing twice (owner, 20 Dec 2026).
 * Facts only, in the usual colours: a budget that is short each month says so plainly, with no
 * alarm styling and no list of services.
 */
export const BudgetOverview: FC<BudgetOverviewProps> = ({ entries, picture: pictureProp }) => {
  const { formatCurrency } = useFormatCurrency();
  // Without a picture from the container, the same engine builder runs on the entries alone.
  const picture = useMemo(
    () => pictureProp ?? buildWorkspacePicture({ budgetEntries: entries }),
    [pictureProp, entries],
  );
  // The engine's facts: the figures, which prompt applies and what the left over leaves out.
  const facts = selectBudgetOverview(picture);
  const budgetWorkings = isFigureKnown(picture.budget) ? picture.budget.value.workings : undefined;
  const { hasIncome, isShort, goingOut, leavesOut, saved } = facts;
  const notSetPrompt =
    facts.prompt?.kind === "refused" ? (
      facts.prompt.notice
    ) : facts.prompt?.kind === "takeHomeNotSet" ? (
      <>
        Your take-home pay is not set, so what is left over is unknown.{" "}
        <Link className={inlineLink()} to="/app/profile#settings-age-and-pay">
          Add your salary
        </Link>
      </>
    ) : facts.prompt?.kind === "typedTakeHomeNotSet" ? (
      <>
        Your take-home pay is not set, so what is left over is unknown.{" "}
        <Link className={inlineLink()} to="/app/profile#settings-age-and-pay">
          Add your take-home pay
        </Link>
      </>
    ) : facts.prompt?.kind === "housingNotSet" ? (
      "Your housing payment is not set, so what is left over is unknown. Add it in your housing details below."
    ) : null;

  const heroWorking = hasIncome
    ? ((isShort ? budgetWorkings?.shortfall : budgetWorkings?.surplus) ?? undefined)
    : undefined;

  const moneyInCard = (
    <KpiCard
      id="budget-money-in"
      key="income"
      label="Money in"
      value={facts.income}
      valueFormat={{ fractionDigits: 0 }}
      working={budgetWorkings?.income ?? undefined}
    />
  );
  const goingOutCard = (
    <KpiCard
      id="budget-going-out"
      key="out"
      label="Going out"
      value={goingOut}
      valueFormat={{ fractionDigits: 0 }}
      working={goingOut !== null ? budgetWorkings?.goingOut : undefined}
    />
  );
  // Saved only when the budget has savings rows: no £0 card (owner answer 3B, 21 Dec 2026).
  const supportingItems: KpiStripItems =
    saved !== null && saved > 0
      ? [
          moneyInCard,
          goingOutCard,
          <KpiCard
            id="budget-saved"
            key="saved"
            label="Saved"
            value={saved}
            valueFormat={{ fractionDigits: 0 }}
            working={budgetWorkings?.saved ?? undefined}
          />,
        ]
      : [moneyInCard, goingOutCard];

  return (
    <div className={overviewRoot()}>
      <HeroFigure
        emptyPrompt={notSetPrompt ?? "Add your income to see what is left over each month."}
        label={isShort ? "Short" : "Left over"}
        // What the left over leaves out (a refused student loan plan in the linked take-home pay),
        // said once, beside the figure it changes.
        subline={leavesOut ?? undefined}
        value={
          hasIncome ? (
            <span
              className={figure()}
              data-figure="budget.surplus"
              data-figure-sign={isShort ? "-1" : "1"}
            >
              {formatCurrency(facts.heroFigure ?? 0, { maximumFractionDigits: 0 })}
            </span>
          ) : null
        }
        working={heroWorking}
        workingId="budget-left-over-working"
      />
      <KpiStrip
        // One prompt only when both figures are unknown; a known figure is never hidden.
        emptyPrompt={
          facts.supportingUnknown
            ? { title: "Add your income and spending to see money in and going out" }
            : undefined
        }
        items={supportingItems}
      />
    </div>
  );
};
