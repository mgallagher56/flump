import { closedHomeCharts } from "@flump/api-contract";
import { homeChartDataInFull } from "@flump/finance-engine/home-charts";
import type { EveryHomeChartRow, HomeChartData } from "@flump/finance-engine/home-charts";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { useAccountGoalsQuery } from "../../data/accountGoals";
import { useEntitlements } from "../../data/entitlements";
import { isFeatureOn } from "../../data/features";
import type { RolloutFeatures } from "../../data/features";
import { useInvoicesQuery, useWorkLogsQuery } from "../../data/invoicing";
import { usePayHistory } from "../../data/payHistory";
import { queryKeys } from "../../data/queryKeys";
import { useRetirementPlan } from "../../data/retirementPlan";
import type { HomeTaxRecords } from "./useHomeCards";
import type { HomeDataState } from "./useHomeData";

type ReadyRows = Extract<
  Extract<HomeDataState, { status: "ready" }>["rows"],
  { status: "ready" }
>["value"];

export interface HomeChartInputs {
  /** Home's own saved rows. */
  rows: ReadyRows;
  /** The read Home's cards share: a second one here would ask again for a list that failed. */
  taxRecords: HomeTaxRecords;
  /** This month's check-in is finished. */
  checkedIn: boolean;
  /** The profile's version: a save of it may add to the pay history. */
  profileVersion: string | null;
  features: RolloutFeatures;
  offline: boolean;
}

/** Answered, or failed with nothing held. */
const settled = ({ data, error }: { data?: unknown; error: unknown }) =>
  data !== undefined || Boolean(error);

/**
 * The figures behind the charts on Home, from Home's rows and the few reads only a chart needs.
 * Null until those have answered. A read that failed leaves its part null, and the charts that need
 * it say so. `plan` is whether the person may choose their own charts: null while it is not known.
 */
export function useHomeChartData({
  rows,
  taxRecords,
  checkedIn,
  profileVersion,
  features,
  offline,
}: HomeChartInputs): { data: HomeChartData | null; plan: boolean | null } {
  const online = !offline;
  const enforcesPlus = isFeatureOn(features, "plus");
  const logsWork = isFeatureOn(features, "workLog");
  const { profile } = rows;
  const closed = useMemo(
    () =>
      closedHomeCharts({
        features: features ?? [],
        enabledPages: profile?.enabledPages,
        country: profile?.country,
      }),
    [features, profile?.enabledPages, profile?.country],
  );
  const plansRetirement = !closed.includes("retirementIncome");
  const sendsInvoices = !closed.includes("invoiceMonths");
  const retirement = useRetirementPlan({ enabled: online && plansRetirement });
  const invoices = useInvoicesQuery({ enabled: online && sendsInvoices });
  const goals = useAccountGoalsQuery({ enabled: online });
  const payHistory = usePayHistory(profileVersion, online);
  const work = useWorkLogsQuery({ enabled: online && logsWork });
  const entitlements = useEntitlements({ enabled: online && enforcesPlus });
  const answered =
    offline ||
    (settled(goals) &&
      settled(payHistory) &&
      taxRecords.status !== "waiting" &&
      (!logsWork || settled(work)) &&
      (!plansRetirement || settled(retirement)) &&
      (!sendsInvoices || settled(invoices)) &&
      (!enforcesPlus || settled(entitlements)));
  // A failed read forgets its error while it is tried again. The charts, and an editor open over
  // them, stay up through that: only the first answers are waited for.
  const [drawn, setDrawn] = useState(false);
  if (answered && !drawn) {
    setDrawn(true);
  }
  const waits = !answered && !drawn;
  const data = useMemo(() => {
    if (waits) {
      return null;
    }
    const saved: EveryHomeChartRow = {
      ...rows,
      checkedIn,
      taxRecords: taxRecords.data,
      goals: goals.data ?? null,
      payHistory: payHistory.data?.entries ?? null,
      work: logsWork
        ? (work.data?.map(({ date, hoursWorked, amount }) => ({
            date: date.slice(0, 10),
            hours: hoursWorked,
            amount,
          })) ?? null)
        : [],
      retirement:
        retirement.data === undefined
          ? null
          : {
              plan: retirement.data,
              parts: {
                countSpendingSteps: features?.includes("retirementSpendingByAge") === true,
                countLifetimeIsaBonus: features?.includes("retirementLifetimeIsa") === true,
                countFinalSalary: features?.includes("retirementFinalSalary") === true,
              },
            },
      invoices: invoices.data ?? null,
      closed,
      now: rows.today,
    };
    return homeChartDataInFull(saved);
  }, [
    waits,
    rows,
    checkedIn,
    taxRecords.data,
    goals.data,
    payHistory.data,
    logsWork,
    work.data,
    retirement.data,
    invoices.data,
    closed,
    features,
  ]);
  return { data, plan: enforcesPlus ? (entitlements.data?.plus ?? null) : true };
}

/** Reads again what only the charts need, for Home's pull to refresh. Only a read in use is sent. */
export function useRefreshHomeCharts(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all(
      [
        queryKeys.accountGoals(),
        queryKeys.payHistory(null).slice(0, -1),
        queryKeys.workLogs(),
        queryKeys.retirementPlan(),
        queryKeys.invoices(),
        queryKeys.entitlements(),
      ].map((queryKey) => queryClient.refetchQueries({ queryKey, type: "active" })),
    );
  }, [queryClient]);
}
