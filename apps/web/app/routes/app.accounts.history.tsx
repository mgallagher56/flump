import { netWorthBasisFromProfile } from "@flump/finance-engine";
import type { ReactElement } from "react";
import { data, useLoaderData, useSearchParams } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { SnapshotHistoryPage } from "~/features/snapshot/components/SnapshotHistoryPage/SnapshotHistoryPage";
import { londonDate, londonMonth } from "~/features/snapshot/snapshotModel";
import { useSaveSnapshot } from "~/features/snapshot/useSaveSnapshot";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";

export const meta: MetaFunction = () => [{ title: "Net worth history | Flump" }];

/**
 * Net worth history and the monthly check-in (E30 PR2). Saved data only. The check-in saves from
 * the browser through the same-origin `/api` proxy (`PUT /snapshots/:month`), then revalidates.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  // Recorded balances only (E16 PR 5): breathing room moved to Budget and the single-month
  // projection went with the chart rule (P10.6), so the budget is no longer loaded here.
  // The latest completed check-in decides whether this month's check-in is done (CH-3).
  const { accounts, accountDetails, userProfile, latestCheckInMonth } = await loadWorkspaceSnapshot(
    args,
    { includeCheckIns: true },
  );
  // Every month is computed under the user's net worth choices, as on every other page.
  const basis = netWorthBasisFromProfile(userProfile);
  // The saved check-in day sets the "Next check-in" date (UX Batch E). A day, not a figure.
  const checkInDay = userProfile?.checkInDay ?? null;
  return data({
    accounts,
    accountDetails,
    basis,
    checkInDay,
    // Null: never checked in. Missing (the call failed): unknown, so the prompt shows.
    lastCheckInMonth: latestCheckInMonth ?? null,
    currentMonth: londonMonth(),
    today: londonDate(),
  });
};

const AccountsHistory = (): ReactElement => {
  const { accounts, accountDetails, basis, checkInDay, currentMonth, lastCheckInMonth, today } =
    useLoaderData<typeof loader>();
  const [params] = useSearchParams();
  const onSave = useSaveSnapshot(accountDetails);
  return (
    <SnapshotHistoryPage
      accountDetails={accountDetails}
      accounts={accounts}
      basis={basis}
      checkInDay={checkInDay}
      currentMonth={currentMonth}
      initialSheet={params.get("checkIn") === "1" ? "checkIn" : null}
      lastCheckInMonth={lastCheckInMonth}
      onSave={onSave}
      today={today}
    />
  );
};
export default AccountsHistory;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
