import { YOUR_YEAR } from "@flump/copy/yourYear";
import { netWorthBasisFromProfile, withClosedAccounts } from "@flump/finance-engine";
import { useMemo } from "react";
import type { ReactElement } from "react";
import { data, useLoaderData, useSearchParams } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { YourYearPage } from "~/features/your-year/components/YourYearPage/YourYearPage";
import { useYourYearParts } from "~/features/your-year/useYourYearParts";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";

export const meta: MetaFunction = () => [{ title: `${YOUR_YEAR.title} | Flump` }];

/**
 * "Your year" (feature plan F5): recorded balances one calendar year at a time. Saved data only,
 * the same as net worth history. The area gate closes it until the `yourYear` switch is on.
 */
export const loader = async (args: LoaderFunctionArgs) => {
  const {
    accounts: open,
    closedAccounts,
    accountDetails,
    latestCheckInMonth,
  } = await loadWorkspaceSnapshot(args, { includeCheckIns: true });
  const currentMonth = londonMonth();
  return data({
    // Closed accounts keep their months, as on net worth history.
    accounts: withClosedAccounts({ accounts: open, closedAccounts }),
    accountDetails,
    currentMonth,
    // As on net worth history: unknown (the call failed) counts as not done.
    checkedIn: !!latestCheckInMonth && latestCheckInMonth >= currentMonth,
  });
};

export default function YourYearRoute(): ReactElement {
  const { accounts, accountDetails, checkedIn, currentMonth } = useLoaderData<typeof loader>();
  // The saved net worth choices, as Home reads them.
  const profile = useSavedProfile();
  const basis = useMemo(() => netWorthBasisFromProfile(profile), [profile]);
  const [params, setParams] = useSearchParams();
  const parts = useYourYearParts();
  return (
    <YourYearPage
      accountDetails={accountDetails}
      accounts={accounts}
      basis={basis}
      checkedIn={checkedIn}
      currentMonth={currentMonth}
      onYearChange={(next) =>
        setParams(
          { year: String(next) },
          // Every year is already loaded: picking another one reads nothing, and cannot fail.
          { defaultShouldRevalidate: false, preventScrollReset: true, replace: true },
        )
      }
      parts={parts}
      year={Number(params.get("year")) || null}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
