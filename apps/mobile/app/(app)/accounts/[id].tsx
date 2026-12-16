import { router, Stack, useLocalSearchParams } from "expo-router";
import { useOpenTab } from "../../../src/navigation/openTab";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { useShell } from "../../../src/navigation/shell";
import { OPENER_PARAM, sharedPageOpener } from "../../../src/navigation/sidebarNav";
import { AccountDetail } from "../../../src/screens/AccountDetail/AccountDetail";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * One account's page (S6), also opened by `flump://accounts/<id>`. The header carries the
 * account's name. Restored without reaching Flump, it shows the saved figures with their age (S7), or says so with Try again.
 */
export default function AccountDetailRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { id = "", [OPENER_PARAM]: opener } = useLocalSearchParams<{
    id: string;
    [OPENER_PARAM]?: string;
  }>();
  // The edit form belongs to the page that opened this one, as this page does (`sidebarPlace`).
  const from = sharedPageOpener(opener);
  return (
    <FocusedScreen>
      <OfflineReading>
        <AccountDetail
          id={id}
          onSignOut={shell.signOut}
          marketingOrigin={shell.marketingOrigin}
          // Web's owner page: the app's Mortgage and Cards and loans screens (E12 S11).
          onOpenOwnerPage={(page) =>
            router.push({
              pathname: "/page/[key]",
              params: { key: page === "debts" ? "debt" : "mortgage" },
            })
          }
          onBackToAccounts={() => openTab("/accounts")}
          onEdit={() =>
            router.push({
              pathname: "/accounts/[id]/edit",
              params: from ? { id, [OPENER_PARAM]: from } : { id },
            })
          }
          header={(title) => <Stack.Screen options={{ title }} />}
        />
      </OfflineReading>
    </FocusedScreen>
  );
}
