import {
  closedHomeCharts,
  InvoiceListResponse,
  RetirementPlanResponse,
  WorkLogEntryListResponse,
} from "@flump/api-contract";
import type { EntitlementsResponse, FeatureKey, SavedHomeCharts } from "@flump/api-contract";
import { homeChartData, homeChartDataInFull } from "@flump/finance-engine/home-charts";
import type {
  EveryHomeChartRow,
  HomeChartData,
  HomeChartRows,
} from "@flump/finance-engine/home-charts";
import { data } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { readUserGoals } from "~/features/savings/goalActions.server";
import { loadPayHistory } from "~/features/take-home/payHistory.server";
import {
  backendFetch,
  backendFetchAll,
  loadWorkspacePicture,
} from "~/services/backend-client.server";
import { readEntitlements } from "~/services/entitlements.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { londonMonth } from "~/utils/londonMonth";
import type { RolloutFeatures } from "~/utils/rollout";
import { chartsOnHome } from "./chartsOnHome";
import type { HomeChartPlace } from "./chartsOnHome";
import { openRetirementParts } from "./retirementParts";

export interface HomeChartsLoad {
  chartData: HomeChartData;
  /** Flump Plus, or Plus is not enforced yet: the person may choose their own charts. */
  canCustomise: boolean;
}

/** What Home's loader knows of the charts before their figures are asked for. */
export interface HomeChartsPlan {
  places: Array<HomeChartPlace>;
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

/** The rows only the worked-out charts read, each null when it could not be read or its area is closed. */
async function loadWorkedOutRows(
  profile: ChartProfile,
  features: ReadonlyArray<FeatureKey>,
  accessToken: string,
  signal: AbortSignal,
): Promise<Pick<EveryHomeChartRow, "retirement" | "invoices" | "closed">> {
  const closed = closedHomeCharts({
    features,
    enabledPages: profile?.enabledPages,
    country: profile?.country,
  });
  const [retirement, invoices] = await Promise.all([
    closed.includes("retirementIncome")
      ? null
      : backendFetch("/retirement-plan", {
          accessToken,
          signal,
          schema: RetirementPlanResponse,
        }).catch((): null => null),
    closed.includes("invoiceMonths")
      ? null
      : backendFetchAll("/invoices", {
          accessToken,
          signal,
          schema: InvoiceListResponse,
          items: (page) => page.invoices,
        }).catch((): null => null),
  ]);
  return {
    retirement: retirement && { plan: retirement.plan, parts: openRetirementParts(features) },
    invoices,
    closed,
  };
}

type Workspace = Awaited<ReturnType<typeof loadWorkspacePicture>>;

/** The snapshot leaves its profile untyped; the charts read it as the engine's rows do. */
type ChartProfile = HomeChartRows["profile"] & { enabledPages?: ReadonlyArray<string> | null };
const savedProfile = ({ userProfile }: { userProfile: ChartProfile }) => userProfile;
const savedCharts = ({ userProfile }: { userProfile: SavedHomeCharts | null }) => userProfile ?? {};

type LaterRows = Pick<HomeChartRows, "goals" | "payHistory" | "work">;

const chartRowsOf = (workspace: Workspace, later: LaterRows): HomeChartRows => {
  const now = new Date();
  return {
    profile: savedProfile(workspace),
    accounts: workspace.accounts,
    closedAccounts: workspace.closedAccounts,
    accountDetails: workspace.accountDetails,
    budgetEntries: workspace.budgetEntries,
    taxRecords: workspace.taxRecords,
    checkedIn: workspace.latestCheckInMonth === londonMonth(now),
    ...later,
    now,
  };
};

const readCanCustomise = async (
  features: RolloutFeatures,
  accessToken: string,
  signal: AbortSignal,
): Promise<boolean> => {
  const entitlements: EntitlementsResponse = features?.includes("plus")
    ? await readEntitlements(accessToken, signal)
    : null;
  return entitlements === null || entitlements.plus;
};

/**
 * Where the charts go on Home, so the page keeps their places while their figures are on the way.
 * Null while the charts are not open to this person. None of the default charts reads the rows
 * that only `loadHomeCharts` asks for, and a chart of the person's own always has its place.
 */
export async function planHomeCharts(
  workspace: Workspace,
  features: RolloutFeatures,
  accessToken: string,
  signal: AbortSignal,
): Promise<HomeChartsPlan | null> {
  if (!features?.includes("homeCharts")) {
    return null;
  }
  const saved = savedCharts(workspace);
  // Whether the person has Flump Plus only matters to someone with charts of their own.
  const canCustomise = saved.homeCharts
    ? await readCanCustomise(features, accessToken, signal).catch(() => false)
    : false;
  const data = homeChartData(chartRowsOf(workspace, { goals: [], payHistory: null, work: [] }));
  return {
    places: chartsOnHome(saved, canCustomise, data).map(({ id, width, isShown }) => ({
      id,
      width,
      isShown,
    })),
  };
}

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
  const reading = loadWorkspacePicture(args, { includeCheckIns: true });
  const [workspace, workedOutRows, goals, payHistory, work, canCustomise] = await Promise.all([
    reading,
    reading.then((saved) => loadWorkedOutRows(savedProfile(saved), features, accessToken, signal)),
    readUserGoals(accessToken, signal),
    loadPayHistory(accessToken, signal),
    features.includes("workLog") ? loadWork(accessToken, signal) : Promise.resolve<WorkRows>([]),
    readCanCustomise(features, accessToken, signal).catch(throwRouteError),
  ]);
  const answer: HomeChartsLoad = {
    chartData: homeChartDataInFull({
      ...chartRowsOf(workspace, { goals, payHistory, work }),
      ...workedOutRows,
    }),
    canCustomise,
  };
  return Response.json(answer, { headers: { "Cache-Control": "private, no-store" } });
}
