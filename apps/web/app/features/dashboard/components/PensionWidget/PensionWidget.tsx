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

export interface PensionWidgetProps {
  data: {
    totalPensionBalance: number;
    potsCount: number;
    potsWorking?: FigureWorking | null;
  };
  graph?: HomeCardLineView | null;
}

/** The pension section card: the pots total. */
export const PensionWidget: FC<PensionWidgetProps> = ({ data, graph = null }) => {
  const known = data.potsCount > 0 && Number.isFinite(data.totalPensionBalance);
  const words = balanceCardWords("pension", known);
  return (
    <WidgetCard
      colour={SECTION_COLOURS.pension}
      figure={
        known ? (
          <SharedFigure name="pension-total">
            <Money fractionDigits={0} size="lg" value={data.totalPensionBalance} />
          </SharedFigure>
        ) : null
      }
      graph={known ? graph : null}
      icon={WIDGET_ICONS.pension}
      id="pension"
      label={HOME_CARD.pension.label}
      line={known && !graph ? HOME_LINE_PROMPTS.pension : words.line}
      link={{
        to: words.link.to === "open" ? "/app/pension" : QUICK_ACTION_ROUTES.addPensionPot,
        label: words.link.label,
      }}
      title={HOME_CARD.pension.title}
      working={known ? (data.potsWorking ?? null) : null}
    />
  );
};
