import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";

export interface MortgageWidgetProps {
  data: {
    mortgageBalance: number;
    hasMortgageAccount: boolean;
    working?: FigureWorking | null;
  };
}

/** The mortgage section card: the saved balance on the mortgage account. */
export const MortgageWidget: FC<MortgageWidgetProps> = ({ data }) => {
  const balance = Math.abs(Number(data.mortgageBalance) || 0);
  const known = data.hasMortgageAccount && balance > 0;
  return (
    <WidgetCard
      figure={
        known ? (
          <SharedFigure name="mortgage-balance">
            <Money fractionDigits={0} size="lg" value={balance} />
          </SharedFigure>
        ) : null
      }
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
