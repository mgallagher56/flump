import { WorkLogEntryListResponse } from "@flump/api-contract";
import type { EntitlementsResponse } from "@flump/api-contract";
import { homeChartData } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartRows } from "@flump/finance-engine/home-charts";
import { data } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { readEntitlements } from "~/features/plus/plus.server";
import { readUserGoals } from "~/features/savings/goalActions.server";
import { loadPayHistory } from "~/features/take-home/payHistory.server";
import { backendFetchAll, loadWorkspacePicture } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { londonMonth } from "~/utils/londonMonth";

export interface HomeChartsLoad {
  chartData: HomeChartData;
  /** Flump Plus, or Plus is not enforced yet: the person may choose their own charts. */
  canCustomise: boolean;
}

type WorkRows = HomeChartRows["work"];

/** The work log, or null when it could not be read: Days worked then says so. */
const loadWork = (accessToken: string, signal: AbortSignal): Promise<WorkRows> =>
  backendFetchAll("/work-logs", {
    schema: WorkLogEntryListResponse,
    accessToken,
    signal,
    items: (page) => page.entries,
  }).then(
    (entries) =>
      entries.map(({ date, hoursWorked, amount }) => ({
        date: date.slice(0, 10),
        hours: hoursWorked,
        amount,
      })),
    () => null,
  );

/** The snapshot leaves its profile untyped; the charts read it as the engine's rows do. */
const savedProfile = ({ userProfile }: { userProfile: HomeChartRows["profile"] }) => userProfile;

/**
 * The person's own saved figures for the charts on Home, and whether they may choose their own
 * charts. Asked for by the page once it has drawn, so Home never waits for a chart.
 */
export async function loadHomeCharts(args: LoaderFunctionArgs) {
  const accessToken = requireAccessToken(await getAuthSession(args, { ensureSignedIn: true }));
  const { signal } = args.request;
  const features = await loadRootFeatures(accessToken, signal);
  if (!features?.includes("homeCharts")) {
    throw data(null, { status: 404 });
  }
  const now = new Date();
  const [workspace, goals, payHistory, work, entitlements] = await Promise.all([
    loadWorkspacePicture(args, { includeCheckIns: true }),
    readUserGoals(accessToken, signal),
    loadPayHistory(accessToken, signal),
    features.includes("workLog") ? loadWork(accessToken, signal) : Promise.resolve<WorkRows>([]),
    features.includes("plus")
      ? readEntitlements(accessToken, signal).catch(throwRouteError)
      : Promise.resolve<EntitlementsResponse>(null),
  ]);
  const chartData = homeChartData({
    profile: savedProfile(workspace),
    accounts: workspace.accounts,
    closedAccounts: workspace.closedAccounts,
    accountDetails: workspace.accountDetails,
    budgetEntries: workspace.budgetEntries,
    taxRecords: workspace.taxRecords,
    checkedIn: workspace.latestCheckInMonth === londonMonth(now),
    goals,
    payHistory,
    work,
    now,
  });
  const answer: HomeChartsLoad = {
    chartData,
    canCustomise: entitlements === null || entitlements.plus,
  };
  return Response.json(answer, { headers: { "Cache-Control": "private, no-store" } });
}
