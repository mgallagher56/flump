import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { router, useLocalSearchParams } from "expo-router";
import { AreaGate } from "../../../src/navigation/areaGate";
import { useOpenTab } from "../../../src/navigation/openTab";
import { FocusedScreen } from "../../../src/navigation/screenFocus";
import { NET_WORTH_SETTINGS_ROUTE, useShell } from "../../../src/navigation/shell";
import { Accounts } from "../../../src/screens/Accounts/Accounts";
import { OfflineReading } from "../../../src/screens/OfflineReading/OfflineReading";

/**
 * Accounts: the list of what you own and owe (S6). Restored without reaching Flump, it shows the
 * saved figures with their age (S7), or says so with Try again, as Home does.
 */
export default function AccountsTab() {
  const shell = useShell();
  const openTab = useOpenTab();
  // A save that left something out comes back here with what to say (web's toast).
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  return (
    <AreaGate pageKey="accounts">
      <FocusedScreen>
        <OfflineReading>
          <Accounts
            onSignOut={shell.signOut}
            marketingOrigin={shell.marketingOrigin}
            onOpenAccount={(id) => router.push({ pathname: "/accounts/[id]", params: { id } })}
            onUpdateBalance={(id) =>
              router.push({ pathname: "/accounts/[id]", params: { id, update: "1" } })
            }
            onEditAccount={(id) => router.push({ pathname: "/accounts/[id]/edit", params: { id } })}
            onAddAccount={() => router.push("/accounts/new")}
            onAddEstimate={() =>
              router.push({ pathname: "/accounts/new", params: { estimate: "1" } })
            }
            notice={notice === "mortgage-not-linked" ? ACCOUNT_FORM.mortgageNotLinked : null}
            onOpenHistory={() => router.push("/accounts/history")}
            onOpenCheckIn={() => router.push("/check-in")}
            onChangeWhatCounts={() => router.push(NET_WORTH_SETTINGS_ROUTE)}
            onOpenSavings={() => openTab("/savings")}
          />
        </OfflineReading>
      </FocusedScreen>
    </AreaGate>
  );
}
