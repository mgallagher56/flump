import type { FigureWorking, PensionRateShare } from "@flump/finance-engine";
import { formatNumber, Money } from "@repo/ui";
import type { FC } from "react";
import { QUICK_ACTION_ROUTES } from "~/components/navigation/quickActions";
import { WIDGET_ICONS } from "../../widgetIcons";
import { WidgetCard } from "../WidgetCard/WidgetCard";

export interface PensionWidgetProps {
  data: {
    totalPensionBalance: number;
    potsCount: number;
    employeePercent?: number | null;
    employerPercent?: number | null;
    potsWorking?: FigureWorking | null;
    rateShare?: PensionRateShare | null;
  };
  /**
   * The KPI strip already shows the pension pots (no debt to show there), so the card shows the
   * contribution rate instead: a figure appears once per page (E16 P6).
   */
  potInStrip?: boolean;
}

/** The pension section card: the pots total, or the contribution rate when the strip has the pot. */
export const PensionWidget: FC<PensionWidgetProps> = ({ data, potInStrip = false }) => {
  if (!potInStrip) {
    const known = data.potsCount > 0 && Number.isFinite(data.totalPensionBalance);
    return (
      <WidgetCard
        figure={
          known ? <Money fractionDigits={0} size="lg" value={data.totalPensionBalance} /> : null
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
  }

  const rateShare = data.rateShare ?? null;
  const ratesKnown = rateShare !== null;
  const total = rateShare?.total ?? null;
  return (
    <WidgetCard
      figure={
        total === null
          ? null
          : formatNumber(total, {
              kind: "percent",
              fractionDigits: Number.isInteger(total) ? 0 : 1,
            }).text
      }
      icon={WIDGET_ICONS.pension}
      id="pension"
      label="Paid in, as a share of pay"
      line={
        ratesKnown
          ? "You and your employer together."
          : "Add what you and your employer pay in to see it here."
      }
      link={
        ratesKnown
          ? { to: "/app/pension", label: "Open pension" }
          : { to: "/app/pension#pension-details", label: "Add contribution rates" }
      }
      title="Pension"
      working={rateShare?.working ?? null}
      workingId="widget-pension-rate-share-working"
    />
  );
};
