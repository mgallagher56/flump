import { HOME_LINE_PROMPTS } from "@flump/copy/homeLines";
import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { QUICK_ACTION_ROUTES } from "~/components/navigation/quickActions";
import type { HomeCardLineView } from "../../homeCardLines";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";

interface SavingsWidgetData {
  totalSavingsBalance: number;
  accountsCount: number;
  working?: FigureWorking | null;
}

export interface SavingsWidgetProps {
  data?: SavingsWidgetData | null;
  graph?: HomeCardLineView | null;
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** The savings section card: the saved balance across savings and investment accounts. */
export const SavingsWidget: FC<SavingsWidgetProps> = ({ data, graph = null }) => {
  const known = Boolean(data && data.accountsCount > 0 && finite(data.totalSavingsBalance));
  return (
    <WidgetCard
      figure={
        known && data ? (
          <SharedFigure name="savings-total">
            <Money fractionDigits={0} size="lg" value={data.totalSavingsBalance} />
          </SharedFigure>
        ) : null
      }
      graph={known ? graph : null}
      icon={WIDGET_ICONS.savings}
      id="savings"
      label="Savings and investments"
      line={
        known
          ? graph
            ? "Across your savings and investment accounts."
            : HOME_LINE_PROMPTS.savings
          : "Add a savings account to see your balance here."
      }
      link={
        known
          ? { to: "/app/savings", label: "Open savings" }
          : { to: QUICK_ACTION_ROUTES.addSavingsAccount, label: "Add a savings account" }
      }
      title="Savings"
      working={known ? (data?.working ?? null) : null}
    />
  );
};
