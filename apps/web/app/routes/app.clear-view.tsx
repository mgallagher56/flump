import { CLEAR_VIEW } from "@flump/copy/clearView";
import { selectCheckInPartDone } from "@flump/finance-engine";
import { selectClearViewFromRows } from "@flump/finance-engine/clear-view";
import type { HomeCardsRows } from "@flump/finance-engine/home-cards";
import { formatDate } from "@flump/format";
import { useState } from "react";
import type { ReactElement } from "react";
import { redirect, useLoaderData, useNavigate } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { SETTINGS_ROUTE } from "~/components/navigation/navConfig";
import { ClearViewPage } from "~/features/clear-view/components/ClearViewPage/ClearViewPage";
import { PLAIN_SHELL_HANDLE } from "~/features/onboarding/focusedShell";
import { CHECK_IN_ROUTE, isCheckInDue } from "~/features/snapshot/checkInDue";
import { londonDate, londonMonth } from "~/features/snapshot/snapshotModel";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import { loadWorkspacePicture } from "~/services/backend-client.server";
import type { WorkspacePicture } from "~/services/backend-client.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { useMarketingOrigin } from "~/utils/legalLinks";
import { isFeatureOn } from "~/utils/rollout";

/** The page draws its own bar, on a plain background. */
export const handle = PLAIN_SHELL_HANDLE;

export const meta: MetaFunction = () => [{ title: `${CLEAR_VIEW.title} | Flump` }];

/** The saved rows, with the profile typed by the fields read here: the shared loader leaves it loose. */
type SavedRows = Omit<WorkspacePicture, "userProfile"> & {
  userProfile: (HomeCardsRows["profile"] & { checkInDay?: number | null }) | null;
};

export const loader = async (args: LoaderFunctionArgs) => {
  const today = new Date();
  const saved: SavedRows = await loadWorkspacePicture(args, { includeCheckIns: true });
  // The backend has no route of this area's own to refuse, so the page asks that it is known to be
  // open. Home stays Home while that is not known, so the two never send a person back and forth.
  const features = saved.accessToken
    ? await loadRootFeatures(saved.accessToken, args.request.signal)
    : null;
  if (!features?.includes("clearView")) {
    throw redirect("/");
  }
  const { accounts, accountDetails, latestCheckInMonth, latestStartedCheckInMonth } = saved;
  const currentMonth = londonMonth();
  const checkInDue = isCheckInDue({
    currentMonth,
    lastCheckInMonth: latestCheckInMonth,
    checkInDay: saved.userProfile?.checkInDay ?? null,
    today: londonDate(today),
  });
  return {
    view: selectClearViewFromRows({ ...saved, profile: saved.userProfile, today }),
    date: formatDate(today),
    // As on Home: with no account there is nothing to check in.
    checkIn:
      checkInDue && accounts.length > 0
        ? selectCheckInPartDone({
            accounts,
            details: accountDetails,
            currentMonth,
            latestStartedMonth: latestStartedCheckInMonth,
            latestCompletedMonth: latestCheckInMonth,
          })
          ? "partDone"
          : "due"
        : null,
  } as const;
};

export default function ClearViewRoute(): ReactElement {
  const { view, date, checkIn } = useLoaderData<typeof loader>();
  const features = useRolloutFeatures();
  const { updateProfile } = useUserProfile();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "switching" | "failed">("idle");

  const switchToFullView = async () => {
    setState("switching");
    try {
      // Home reads the saved choice as it opens, so nothing here needs to load again first.
      await updateProfile({ clearView: false }, { reload: false });
      await navigate("/");
    } catch {
      setState("failed");
    }
  };

  return (
    <ClearViewPage
      checkIn={
        checkIn && isFeatureOn(features, "checkIn")
          ? {
              to: CHECK_IN_ROUTE,
              label: checkIn === "partDone" ? CLEAR_VIEW.continueCheckIn : CLEAR_VIEW.startCheckIn,
            }
          : null
      }
      date={date}
      onPrint={() => window.print()}
      onSwitch={() => void switchToFullView()}
      contactAt={`${useMarketingOrigin()}/contact`}
      settingsAt={`${SETTINGS_ROUTE}?tab=general#settings-view`}
      switchFailed={state === "failed"}
      switching={state === "switching"}
      updateAt={{
        accounts: isFeatureOn(features, "accountsList") ? "/app/accounts" : null,
        budget: isFeatureOn(features, "budget") ? "/app/budget" : null,
      }}
      view={view}
    />
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "~/features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
