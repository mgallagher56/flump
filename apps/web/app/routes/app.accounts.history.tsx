import { netWorthBasisFromProfile, withClosedAccounts } from "@flump/finance-engine";
import type { ReactElement } from "react";
import { data, useLoaderData, useSearchParams } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { loadHouseholdPageView } from "~/features/household/household.server";
import { SnapshotHistoryPage } from "~/features/snapshot/components/SnapshotHistoryPage/SnapshotHistoryPage";
import { londonDate, londonMonth } from "~/features/snapshot/snapshotModel";
import { useSaveSnapshot } from "~/features/snapshot/useSaveSnapshot";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { isFeatureOn } from "~/utils/rollout";

export const meta: MetaFunction = () => [{ title: "Net worth history | Flump" }];

/**
 * Net worth history and the monthly check-in (E30 PR2). Saved data only. The check-in saves from
 * the browser through the same-origin `/api` proxy (`PUT /snapshots/:month`), then revalidates.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  // Recorded balances only (E16 PR 5): breathing room moved to Budget and the single-month
  // projection went with the chart rule (P10.6), so the budget is no longer loaded here.
  // The latest completed check-in decides whether this month's check-in is done (CH-3).
  const { accounts, closedAccounts, accountDetails, userProfile, latestCheckInMonth, accessToken } =
    await loadWorkspaceSnapshot(args, { includeCheckIns: true });
  const householdView = accessToken
    ? await loadHouseholdPageView(accessToken, args.request.signal)
    : null;
  // Every month is computed under the user's net worth choices, as on every other page.
  const basis = netWorthBasisFromProfile(userProfile);
  // The saved check-in day sets the "Next check-in" date (UX Batch E). A day, not a figure.
  const checkInDay = userProfile?.checkInDay ?? null;
  return data({
    // Closed accounts keep their months, so past net worth stays as it was. The check-in skips them.
    accounts: withClosedAccounts({ accounts, closedAccounts }),
    accountDetails,
    basis,
    checkInDay,
    // Null: never checked in. Missing (the call failed): unknown, so the prompt shows.
    lastCheckInMonth: latestCheckInMonth ?? null,
    currentMonth: londonMonth(),
    today: londonDate(),
    householdView,
  });
};

const AccountsHistory = (): ReactElement => {
  const {
    accounts,
    accountDetails,
    basis,
    checkInDay,
    currentMonth,
    lastCheckInMonth,
    today,
    householdView,
  } = useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const onSave = useSaveSnapshot(accountDetails);
  // Offered only when the flags were read and it is on: unknown never shows an unopened page.
  const features = useRolloutFeatures();
  const yourYear = features?.includes("yourYear") === true;
  return (
    <SnapshotHistoryPage
      accountDetails={accountDetails}
      accounts={accounts}
      basis={basis}
      checkInOpen={isFeatureOn(features, "checkIn")}
      checkInDay={checkInDay}
      currentMonth={currentMonth}
      householdView={householdView}
      initialSheet={params.get("checkIn") === "1" ? "checkIn" : null}
      lastCheckInMonth={lastCheckInMonth}
      onSave={onSave}
      today={today}
      yourYear={yourYear}
    />
  );
};
export default AccountsHistory;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
