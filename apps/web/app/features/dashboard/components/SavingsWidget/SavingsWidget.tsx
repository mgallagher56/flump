import { balanceCardWords, HOME_CARD } from "@flump/copy/homeCards";
import { HOME_LINE_PROMPTS } from "@flump/copy/homeLines";
import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { QUICK_ACTION_ROUTES } from "~/components/navigation/quickActions";
import type { HomeCardLineView } from "../../homeCardLines";
import { SECTION_COLOURS } from "../../sectionColours";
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
  const words = balanceCardWords("savings", known);
  return (
    <WidgetCard
      colour={SECTION_COLOURS.savings}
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
      label={HOME_CARD.savings.label}
      line={known && !graph ? HOME_LINE_PROMPTS.savings : words.line}
      link={{
        to: words.link.to === "open" ? "/app/savings" : QUICK_ACTION_ROUTES.addSavingsAccount,
        label: words.link.label,
      }}
      title={HOME_CARD.savings.title}
      working={known ? (data?.working ?? null) : null}
    />
  );
};
