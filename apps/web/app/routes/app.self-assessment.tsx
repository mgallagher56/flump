import { withClosedAccounts } from "@flump/finance-engine";
import type { ReactElement } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { data } from "react-router";
import TaxContainer from "~/containers/tax/TaxContainer";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { driveReceiptsConfig } from "~/features/tax/driveReceipts.server";
import { mtdNoticePosition } from "~/features/tax/mtdNotice";
import { taxAction } from "~/features/tax/taxActions.server";
import { loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { revalidateOnConflict } from "~/services/conflict";

/** Shared with each income source's page (`app.self-assessment_.$source`). */
export const action = taxAction;

export const meta: MetaFunction = () => [{ title: "Self Assessment | Flump" }];

// A save refused with 412 reloads the saved data, so the form shows and sends the latest version.
export const shouldRevalidate = revalidateOnConflict;

export const loader = async (args: LoaderFunctionArgs) => {
  const workspace = await loadWorkspaceSnapshot(args, {
    includeTax: true,
  });
  const { taxRecords, userProfile, user } = workspace;
  // An account closed since (a property sold, say) still names and shares out the year's records.
  const accounts = withClosedAccounts(workspace);
  // Making Tax Digital notice (E28): worked out here, on the Europe/London date, so server and
  // browser agree.
  const mtdPosition = mtdNoticePosition({
    records: taxRecords,
    employmentType: userProfile?.employmentType ?? null,
    accounts,
    today: londonDate(),
  });
  return data({
    records: taxRecords,
    userProfile,
    accounts,
    user,
    mtdPosition,
    // The Google Drive Picker's three public values, or null (no "Choose from Google Drive").
    // Sent by this page's loader, not root's `window.ENV`, which holds the Sentry keys only (E20-N8).
    driveReceipts: driveReceiptsConfig(),
  });
};

const TaxRoute = (): ReactElement => {
  return <TaxContainer />;
};

export default TaxRoute;

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
