import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import type { HomeCardLineView } from "../../homeCardLines";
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
  return (
    <WidgetCard
      figure={known ? <Money fractionDigits={0} size="lg" value={balance} /> : null}
      graph={known ? graph : null}
      icon={WIDGET_ICONS.mortgage}
      id="mortgage"
      label="Mortgage balance"
      line={known ? "From your mortgage account." : "Add your mortgage to see its balance here."}
      link={
        known
          ? { to: "/app/mortgage", label: "Open mortgage" }
          : { to: "/app/mortgage?add=1", label: "Add your mortgage" }
      }
      title="Mortgage"
      working={known ? (data.working ?? null) : null}
    />
  );
};
