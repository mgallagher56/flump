import { balanceCardWords, HOME_CARD } from "@flump/copy/homeCards";
import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import type { HomeCardLineView } from "../../homeCardLines";
import { SECTION_COLOURS } from "../../sectionColours";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";

export interface MortgageWidgetProps {
  data: {
    mortgageBalance: number;
    hasMortgageAccount: boolean;
    working?: FigureWorking | null;
  };
  graph?: HomeCardLineView | null;
}

/** The mortgage section card: the saved balance on the mortgage account. */
export const MortgageWidget: FC<MortgageWidgetProps> = ({ data, graph = null }) => {
  const balance = Math.abs(Number(data.mortgageBalance) || 0);
  const known = data.hasMortgageAccount && balance > 0;
  const words = balanceCardWords("mortgage", known);
  return (
    <WidgetCard
      colour={SECTION_COLOURS.mortgage}
      figure={known ? <Money fractionDigits={0} size="lg" value={balance} /> : null}
      graph={known ? graph : null}
      icon={WIDGET_ICONS.mortgage}
      id="mortgage"
      label={HOME_CARD.mortgage.label}
      line={words.line}
      link={{
        to: words.link.to === "open" ? "/app/mortgage" : "/app/mortgage?add=1",
        label: words.link.label,
      }}
      title={HOME_CARD.mortgage.title}
      working={known ? (data.working ?? null) : null}
    />
  );
};
