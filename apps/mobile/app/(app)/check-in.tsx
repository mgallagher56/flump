import { Redirect, router } from "expo-router";
import { useSession } from "../../src/auth/SessionProvider";
import { useRefreshCheckInOnLeave } from "../../src/data/checkIn";
import { AreaGate } from "../../src/navigation/areaGate";
import { CheckIn } from "../../src/screens/CheckIn/CheckIn";

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * The monthly check-in (E12 S3, plan 9.6). Signed in only: any other state goes back to the first
 * route, which shows the screen for it. Saved data is read again when the check-in closes, so the
 * row on the signed-in screen reflects what was saved.
 */
export default function CheckInRoute() {
  const app = useSession();
  useRefreshCheckInOnLeave();
  const status = app?.state.status;
  if (!app || (status !== "signedIn" && status !== "restoredOffline")) {
    return <Redirect href="/" />;
  }
  return (
    <AreaGate pageKey="checkIn">
      <CheckIn
        offline={status === "restoredOffline"}
        marketingOrigin={app.marketingOrigin}
        onAddAccount={() => router.push("/accounts/new")}
        onClose={close}
      />
    </AreaGate>
  );
}
