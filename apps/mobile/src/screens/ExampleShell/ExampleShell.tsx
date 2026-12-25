import type { FeatureKey } from "@flump/api-contract";
import { EXAMPLE_NOTICE } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { BackHandler, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { exampleSession } from "../../auth/exampleSession";
import { SessionProvider } from "../../auth/SessionProvider";
import type { AppSession } from "../../auth/SessionProvider";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { ExampleBar } from "../../components/ExampleBar/ExampleBar";
import { SavingOffContext } from "../../components/SheetModal/savingOff";
import { ApiProvider } from "../../data/ApiProvider";
import { createExampleData } from "../../data/exampleData";
import { OutboxProvider } from "../../data/OutboxProvider";
import { ExampleContext } from "../../navigation/exampleMode";
import type { ExampleMode } from "../../navigation/exampleMode";
import { ShellContext } from "../../navigation/shell";
import type { Shell } from "../../navigation/shell";
import { SectionOpenProvider } from "../../theme/SectionOpenProvider/SectionOpenProvider";
import { styles } from "./ExampleShell.styles";

export interface ExampleShellProps {
  app: AppSession;
  offered: ReadonlyArray<ExampleId>;
  /** The areas open to everyone. */
  open: ReadonlyArray<FeatureKey>;
  /** The example picked first. */
  first: ExampleId;
  onCreateAccount: () => void;
  onLeave: () => void;
  /** Android's Back with nothing left to go back to in the example. */
  onBack: () => void;
  /** The signed-in app's pages. */
  children: ReactNode;
}

/**
 * The signed-in app's own pages, filled in with an example (owner, 24 December 2026). Everything
 * they read comes from here in place of the app's root: a session that does nothing, an API client
 * that answers from built-in figures and its own query client. So an example can never read, change
 * or keep anything of a real account, and closing it drops it all.
 */
export function ExampleShell({
  app,
  offered,
  open,
  first,
  onCreateAccount,
  onLeave,
  onBack,
  children,
}: ExampleShellProps) {
  const [id, setId] = useState(first);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const showNotice = useCallback(() => setNoticeOpen(true), []);
  const [data] = useState(() => createExampleData({ id: first, open, onSave: showNotice }));
  const { width, height } = useWindowDimensions();
  const [session] = useState(() => exampleSession(app, data.api));
  const mode = useMemo<ExampleMode>(
    () => ({
      id,
      offered,
      pick: (next) => {
        setId(next);
        data.show(next);
      },
      createAccount: onCreateAccount,
    }),
    [id, offered, data, onCreateAccount],
  );
  const shell = useMemo<Shell>(
    () => ({
      offline: false,
      signOut: onLeave,
      retry: () => undefined,
      marketingOrigin: session.marketingOrigin,
      webAppOrigin: session.webAppOrigin ?? null,
      apiBaseUrl: session.apiBaseUrl,
    }),
    [onLeave, session],
  );
  // No stack is under the example's first page, so Android's own Back would close the app.
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (router.canGoBack()) {
        return false;
      }
      onBack();
      return true;
    });
    return () => back.remove();
  }, [onBack]);
  return (
    <View style={styles.fill}>
      {/* The bar is dark in both colour themes. Once a page is drawn its own style wins, and says
          the same (`useStackScreenOptions`); as the example closes, this gives way to the app's. */}
      <StatusBar style="light" />
      <ExampleBar onCreateAccount={onCreateAccount} />
      {/* The pages start under the bar, which has already cleared the top of the screen. */}
      <SafeAreaProvider
        style={styles.fill}
        initialMetrics={{
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
          frame: { x: 0, y: 0, width, height },
        }}
      >
        <SessionProvider app={session}>
          <ApiProvider client={data.api} queryClient={data.queryClient}>
            <OutboxProvider api={data.api} queryClient={data.queryClient} offline={false}>
              <ShellContext.Provider value={shell}>
                <ExampleContext.Provider value={mode}>
                  {/* In memory, so a section opened here is not remembered on the phone. */}
                  <SectionOpenProvider>
                    <SavingOffContext.Provider value={showNotice}>
                      {children}
                    </SavingOffContext.Provider>
                  </SectionOpenProvider>
                </ExampleContext.Provider>
              </ShellContext.Provider>
            </OutboxProvider>
          </ApiProvider>
        </SessionProvider>
      </SafeAreaProvider>
      {/* Outside the example, whose own dialogs never open. */}
      <ConfirmDialog
        visible={noticeOpen}
        title={EXAMPLE_NOTICE.title}
        message={EXAMPLE_NOTICE.message}
        confirmLabel={EXAMPLE_NOTICE.createAccount}
        cancelLabel={EXAMPLE_NOTICE.keepLooking}
        tone="default"
        onConfirm={onCreateAccount}
        onCancel={() => setNoticeOpen(false)}
      />
    </View>
  );
}
