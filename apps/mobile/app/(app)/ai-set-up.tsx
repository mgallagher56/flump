import { SET_UP_START } from "@flump/copy/aiSetUp";
import { Redirect, router, Stack } from "expo-router";
import { useCallback } from "react";
import { useOpenTab } from "../../src/navigation/openTab";
import { FocusedScreen } from "../../src/navigation/screenFocus";
import { aiServerAddress } from "../../src/navigation/serverAddress";
import { useShell } from "../../src/navigation/shell";
import { AiSetUpLater } from "../../src/screens/AiSetUp/AiSetUpLater";

export default function AiSetUpRoute() {
  const shell = useShell();
  const openTab = useOpenTab();
  const home = useCallback(() => openTab("/"), [openTab]);
  return (
    <FocusedScreen>
      <Stack.Screen options={{ title: SET_UP_START.file.title }} />
      <AiSetUpLater
        address={aiServerAddress(shell.apiBaseUrl)}
        offline={shell.offline}
        marketingOrigin={shell.marketingOrigin}
        closed={<Redirect href="/" />}
        setUpFirst={<Redirect href="/onboarding" />}
        onFinished={home}
        onLeave={() => (router.canGoBack() ? router.back() : home())}
        onRetry={shell.retry}
        onSignOut={shell.signOut}
        onOpenImports={() => router.push("/imports")}
        onOpenHistory={() => router.push("/accounts/history")}
        header={(shown) => <Stack.Screen options={{ headerShown: shown }} />}
      />
    </FocusedScreen>
  );
}
