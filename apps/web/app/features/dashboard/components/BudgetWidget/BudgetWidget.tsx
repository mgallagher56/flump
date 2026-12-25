import { BREATHING_ROOM_WORDS } from "@flump/copy/budgetShared";
import { budgetCardWords, HOME_CARD } from "@flump/copy/homeCards";
import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { breathingRoomPhrase } from "~/utils/breathingRoom";
import { SECTION_COLOURS } from "../../sectionColours";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";
import { monthsOfCoverText } from "./BudgetWidget.styles";

/** Figures from the loader's financial picture (E23): the card never recomputes them. */
interface BudgetWidgetData {
  monthlyIncome?: number;
  /** Essentials plus discretionary (savings is its own line). */
  monthlyExpenses: number;
  /** From the loader's picture: whether any budget row exists. Sample data may omit it. */
  budgetKnown?: boolean;
  /**
   * Why an unknown budget is unknown when it is not for want of a budget: its linked take-home
   * line is refused because the year's rates are not published. Shown in place of the figure.
   */
  budgetNotice?: string | null;
  /** The engine's months of cover, shown as "Breathing room". Null or missing when not known. */
  monthsOfCover?: number | null;
  /** Engine-built working for spending each month (W5 / G15). */
  outgoingsWorking?: FigureWorking | null;
}

export interface BudgetWidgetProps {
  data?: BudgetWidgetData | null;
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * The budget section card: spending each month, with breathing room as its one line when the
 * picture knows it (owner wording, 15 November 2026: "Breathing room: about 1.5 months"). The
 * figure is the loader's, the same one the Budget page shows.
 */
export const BudgetWidget: FC<BudgetWidgetProps> = ({ data }) => {
  const expenses = data && finite(data.monthlyExpenses) ? data.monthlyExpenses : 0;
  const income = data && finite(data.monthlyIncome) ? data.monthlyIncome : 0;
  const budgetKnown =
    typeof data?.budgetKnown === "boolean" ? data.budgetKnown : income > 0 || expenses > 0;
  const spendingKnown = budgetKnown && expenses > 0;
  const months = data && finite(data.monthsOfCover) ? data.monthsOfCover : null;
  const words = budgetCardWords({
    known: spendingKnown,
    spendingMissing: budgetKnown && !spendingKnown,
    monthsOfCover: months,
    notice: data?.budgetNotice ?? null,
  });

  return (
    <WidgetCard
      colour={SECTION_COLOURS.budget}
      figure={
        spendingKnown ? (
          <span data-figure="budget.outgoings">
            <Money fractionDigits={0} size="lg" value={expenses} />
          </span>
        ) : null
      }
      icon={WIDGET_ICONS.budget}
      id="budget"
      label={HOME_CARD.budget.label}
      line={
        !spendingKnown || months === null ? (
          words.line
        ) : (
          <>
            {BREATHING_ROOM_WORDS.label}:{" "}
            <span className={monthsOfCoverText()} data-figure="monthsOfCover">
              {breathingRoomPhrase(months)}
            </span>
          </>
        )
      }
      link={{ to: "/app/budget", label: words.link.label }}
      title={HOME_CARD.budget.title}
      working={spendingKnown ? (data?.outgoingsWorking ?? null) : null}
    />
  );
};
