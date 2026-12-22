import type { FigureWorking } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { SharedFigure } from "~/components/motion/SharedFigure/SharedFigure";
import { QUICK_ACTION_ROUTES } from "~/components/navigation/quickActions";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";

export interface PensionWidgetProps {
  data: {
    totalPensionBalance: number;
    potsCount: number;
    potsWorking?: FigureWorking | null;
  };
}

/** The pension section card: the pots total. */
export const PensionWidget: FC<PensionWidgetProps> = ({ data }) => {
  const known = data.potsCount > 0 && Number.isFinite(data.totalPensionBalance);
  return (
    <WidgetCard
      figure={
        known ? (
          <SharedFigure name="pension-total">
            <Money fractionDigits={0} size="lg" value={data.totalPensionBalance} />
          </SharedFigure>
        ) : null
      }
      icon={WIDGET_ICONS.pension}
      id="pension"
      label="Pension pots"
      line={known ? "Across the pension pots you have added." : "Add a pension to see it here."}
      link={
        known
          ? { to: "/app/pension", label: "Open pension" }
          : { to: QUICK_ACTION_ROUTES.addPensionPot, label: "Add a pension" }
      }
      title="Pension"
      working={known ? (data.potsWorking ?? null) : null}
    />
  );
};
