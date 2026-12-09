import { router, Stack, useLocalSearchParams } from "expo-router";
import { useShell } from "../../../src/navigation/shell";
import { AccountDetail } from "../../../src/screens/AccountDetail/AccountDetail";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * One account's page (S6), also opened by `flump://accounts/<id>`. The header carries the
 * account's name. Restored without reaching Flump, it shows the saved figures with their age (S7), or says so with Try again.
 */
export default function AccountDetailRoute() {
  const shell = useShell();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  return (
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
        onBackToAccounts={() => router.navigate("/accounts")}
        onEdit={() => router.push({ pathname: "/accounts/[id]/edit", params: { id } })}
        header={(title) => <Stack.Screen options={{ title }} />}
      />
    </OfflineReading>
  );
}
