import { ACCOUNT_FORM_TYPES } from "@flump/finance-engine/account-form";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useShownOnline } from "../../../src/features/offline/useShownOnline";
import { useOpenTab } from "../../../src/navigation/openTab";
import { useShell } from "../../../src/navigation/shell";
import { AccountFormScreen } from "../../../src/screens/AccountForm/AccountForm";
import { Offline } from "../../../src/screens/Offline/Offline";

/** Opened by a link after signing in, the form can be the only page: then there is only Home to go to. */
const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * Add an account (S8), also opened by `flump://accounts/new`; `?estimate=1` opens it as web's
 * "Add an estimate" does, and `?type=Mortgage` on a starting type (the Debt and Mortgage screens'
 * add buttons, S11; Mortgage opens the combined home form with its mortgage on; anything else
 * starts as before), and `&subtype=rental` on a property's kind (buy to let's add). Restored without reaching Flump, it says so.
 */
export default function NewAccountRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { estimate, type, subtype } = useLocalSearchParams<{
    estimate?: string;
    type?: string;
    subtype?: string;
  }>();
  // "Mortgage" is no longer an add type: it opens the combined home form with the mortgage on.
  const startType = type === "Mortgage" ? type : ACCOUNT_FORM_TYPES.find((t) => t === type);
  // A home or property's kind (buy to let's add starts on "rental"); anything else is left out.
  const startKind = subtype === "home" || subtype === "rental" ? subtype : undefined;
  // Opened offline it says so; already open when the connection drops, the form stays with what
  // was typed and its Save waits for the connection (E12 S7 follow-up).
  const shownOnline = useShownOnline(shell.offline);
  if (shell.offline && !shownOnline) {
    return <Offline onRetry={shell.retry} onSignOut={shell.signOut} />;
  }
  return (
    <AccountFormScreen
      // A second link (a widget's Add savings after its Add debt) lands on this same open page, and the
      // form reads its starting type once: another start is another form.
      key={`${estimate}|${startType}|${startKind}`}
      offline={shell.offline}
      open={{ kind: "add", estimate: estimate === "1", type: startType, subtype: startKind }}
      onSaved={(notice) =>
        notice
          ? openTab({ pathname: "/accounts", params: { notice: "mortgage-not-linked" } })
          : close()
      }
      onDeleted={() => openTab("/accounts")}
      onCancel={close}
      onBackToAccounts={() => openTab("/accounts")}
      header={(title) => <Stack.Screen options={{ title }} />}
    />
  );
}
