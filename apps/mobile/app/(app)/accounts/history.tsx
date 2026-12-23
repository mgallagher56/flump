import { router, useLocalSearchParams } from "expo-router";
import { NET_WORTH_HISTORY_WEB_ROUTE, useShell, webLink } from "../../../src/navigation/shell";
import { OPENER_PARAM, sharedPageOpener } from "../../../src/navigation/sidebarNav";
import { NetWorthHistory } from "../../../src/screens/NetWorthHistory/NetWorthHistory";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * Net worth history (S6), also opened by `flump://accounts/history`, from the Accounts list and
 * Home's trend bars. Restored without reaching Flump, it shows the saved figures with their age (S7), or says so with Try again.
 */
export default function NetWorthHistoryRoute() {
  const shell = useShell();
  // The add form belongs to the page that opened this one, as this page does (`sidebarPlace`).
  const from = sharedPageOpener(useLocalSearchParams<{ [OPENER_PARAM]?: string }>()[OPENER_PARAM]);
  return (
    <OfflineReading>
      <NetWorthHistory
        onSignOut={shell.signOut}
        marketingOrigin={shell.marketingOrigin}
        onOpenYourYear={() =>
          router.push(
            from
              ? { pathname: "/accounts/your-year", params: { [OPENER_PARAM]: from } }
              : "/accounts/your-year",
          )
        }
        onOpenCheckIn={() => router.push("/check-in")}
        onAddAccount={() =>
          router.push(
            from
              ? { pathname: "/accounts/new", params: { [OPENER_PARAM]: from } }
              : "/accounts/new",
          )
        }
        links={{
          addEarlierMonths: webLink(shell, NET_WORTH_HISTORY_WEB_ROUTE),
        }}
      />
    </OfflineReading>
  );
}
