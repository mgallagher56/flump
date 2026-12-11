import { router, Stack, useLocalSearchParams } from "expo-router";
import { useOutboxContext } from "../../../../src/data/OutboxProvider";
import { useShownOnline } from "../../../../src/features/offline/useShownOnline";
import { useOpenTab } from "../../../../src/navigation/openTab";
import { useShell } from "../../../../src/navigation/shell";
import { AccountFormScreen } from "../../../../src/screens/AccountForm/AccountForm";
import { Offline } from "../../../../src/screens/Offline/Offline";

/**
 * Edit an account (S8), also opened by `flump://accounts/<id>/edit`. Delete sits inside it, as
 * web's, and goes back to the accounts list. Restored without reaching Flump, an edit is kept on
 * the phone and sent on reconnect (11 December 2026); with no place to keep it, it says offline.
 */
export default function EditAccountRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  // Opened offline it says so; already open when the connection drops, the form stays with what
  // was typed and its Save waits for the connection (E12 S7 follow-up).
  const shownOnline = useShownOnline(shell.offline);
  // Since 11 December 2026 an edit made offline is kept on the phone and sent on reconnect, so the
  // form opens offline too, on the saved figures.
  const keepsEdits = useOutboxContext() !== null;
  if (shell.offline && !shownOnline && !keepsEdits) {
    return <Offline onRetry={shell.retry} onSignOut={shell.signOut} />;
  }
  return (
    <AccountFormScreen
      offline={shell.offline}
      savesLater={shell.offline && keepsEdits}
      open={{ kind: "edit", id }}
      onSaved={() => router.back()}
      onDeleted={() => openTab("/accounts")}
      onCancel={() => router.back()}
      onBackToAccounts={() => openTab("/accounts")}
      header={(title) => <Stack.Screen options={{ title }} />}
    />
  );
}
