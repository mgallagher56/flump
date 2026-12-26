import { AI_DATA_SET_NAME, offeredAiDataSets } from "@flump/api-contract";
import { AI_APP_SETUP } from "@flump/copy/aiAppSetup";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import {
  AI_CONNECTIONS,
  CONTEXT_PACK,
  EXPORT_NEEDS_DATA,
  IMPORTS_SECTION,
  REVOKE_DIALOG,
  SAVED_TOKENS,
} from "@flump/copy/connectAi";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { PLAN } from "@flump/copy/plan";
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { AiAppSetup } from "../../components/AiAppSetup/AiAppSetup";
import { AiDataAccessSection } from "../../components/AiDataAccessSection/AiDataAccessSection";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleSection } from "../../components/CollapsibleSection/CollapsibleSection";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { McpConnectedApps } from "../../components/McpConnectedApps/McpConnectedApps";
import { McpTokenList } from "../../components/McpTokenList/McpTokenList";
import { Screen } from "../../components/Screen/Screen";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { StatusBadge } from "../../components/StatusBadge/StatusBadge";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { WaitingAppRequest } from "../../components/WaitingAppRequest/WaitingAppRequest";
import { CHECK_IN } from "../../copy/checkIn";
import { isFeatureOn, useFeaturesRead } from "../../data/features";
import { useWaitingImports } from "../../data/imports";
import { WRITE_STAGE_SCOPE } from "../../data/mcpTokens";
import type { McpTokenItem } from "../../data/mcpTokens";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { trackAppEvent } from "../../data/visitCounting";
import { createDeviceClipboard } from "../../device/clipboard";
import type { ClipboardWriter } from "../../device/clipboard";
import { useAiDataAccess } from "../../features/ai-connections/useAiDataAccess";
import { useConnectAi } from "../../features/ai-connections/useConnectAi";
import { useMcpConnections } from "../../features/ai-connections/useMcpConnections";
import { isPlusTagged, useExample } from "../../navigation/exampleMode";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Offline } from "../Offline/Offline";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./ConnectAi.styles";

const EDGES = ["right", "bottom", "left"] as const;

export interface ConnectAiProps {
  offline: boolean;
  onRetry: () => void;
  onSignOut: () => void;
  marketingOrigin: string;
  guideUrl?: string;
  serverUrl?: string;
  /** Opens the phone's own Imports list (`flump://imports`), where staged imports are reviewed. */
  onOpenImports: () => void;
  /** Injected clipboard writer for tests; defaults to `createDeviceClipboard()`. */
  clipboard?: ClipboardWriter;
}

interface ToastState {
  message: string;
  count: number;
}

/**
 * Connect AI screen (E12 S16, plan 9.10j), as web's tab: any approval request, then Imports, once a
 * connection may propose changes or an import waits, then connecting an AI app as three steps in page order (owner, 24
 * December 2026): what AI can use, adding Flump in the AI app, and approving the app here. Then any
 * tokens made earlier and copying a summary for any AI assistant. Never wrapped in
 * `OfflineReading` and never cached offline.
 */
export function ConnectAi({
  offline,
  onRetry,
  onSignOut,
  marketingOrigin,
  guideUrl,
  serverUrl,
  onOpenImports,
  clipboard,
}: ConnectAiProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writer = useMemo(() => clipboard ?? createDeviceClipboard(), [clipboard]);
  const data = useConnectAi({ online: !offline });
  const dataAccess = useAiDataAccess({ online: !offline });
  const connectedApps = useMcpConnections({ online: !offline });
  const flags = useFeaturesRead({ enabled: !offline });
  const example = useExample();
  const plusTagged = isPlusTagged(example, flags.features);
  const imports = useWaitingImports({ features: flags.features, online: !offline });
  const importsLine =
    imports.waiting > 0 ? WAITING_IMPORTS.line(imports.waiting) : IMPORTS_SECTION.description;
  const scroll = useRef<ScrollViewInstance>(null);
  const dataAccessY = useRef(0);
  const connectedAppsY = useRef(0);
  const motion = useMotionPreference();
  const glide = !motion.system && !motion.chosen;
  const skeleton = useDelayedLoading(data.loading && data.tokens === null);

  const [copiedSummary, setCopiedSummary] = useState(false);
  const [anonymizeSummary, setAnonymizeSummary] = useState(true);
  const [revokeTarget, setRevokeTarget] = useState<McpTokenItem | null>(null);

  // Null until the apps are read or the person presses it: then it stays as it is, so approving an
  // app does not close the steps above and move the screen.
  const [setupOpen, setSetupOpen] = useState<boolean | null>(null);
  if (setupOpen === null && connectedApps.apps) {
    setSetupOpen(!connectedApps.apps.some((app) => app.status === "approved"));
  }

  const [appsOpen, setAppsOpen] = useState(true);
  // The hook keeps one message for every action, so the request shows only its own.
  const [errorAtTop, setErrorAtTop] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastCount = useRef(0);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  // Counting visits: each time Connect AI is opened, as web's Connect AI tab.
  useEffect(() => {
    trackAppEvent({ name: "connect-ai-open" });
  }, []);

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      for (const timer of activeTimers) {
        clearTimeout(timer);
      }
      activeTimers.length = 0;
    };
  }, []);

  const notify = (message: string) => {
    toastCount.current += 1;
    setToast({ message, count: toastCount.current });
  };

  const scheduleReset = (setter: (value: boolean) => void, delayMs: number) => {
    const timer = setTimeout(() => setter(false), delayMs);
    timers.current.push(timer);
  };

  if (offline) {
    return <Offline onRetry={onRetry} onSignOut={onSignOut} />;
  }

  if (data.loadProblem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }

  if (data.loadProblem !== null && data.loadProblem !== "tokensUnavailable") {
    return (
      <Screen edges={EDGES} testID="connect-ai">
        <ErrorState
          heading={AI_CONNECTIONS.loadErrorHeading}
          body={
            data.loadProblem === "outOfStep"
              ? CHECK_IN.loadErrorOutOfStepBody
              : CHECK_IN.loadErrorBody
          }
          retryLabel={CHECK_IN.tryAgain}
          testID="connect-ai-error"
          retryTestID="connect-ai-retry"
          onRetry={data.retry}
        />
      </Screen>
    );
  }

  if (data.loading && data.tokens === null) {
    return (
      <Screen edges={EDGES} testID="connect-ai">
        {skeleton ? (
          <Skeleton label={AI_CONNECTIONS.loading} lines={4} testID="connect-ai-loading" />
        ) : null}
      </Screen>
    );
  }

  const tokens = data.tokens ?? [];
  // A set whose area is not open to this person is not offered, as a closed area's pages are hidden.
  // With the flags unknown, every set is offered (the backend holds the truth).
  const offeredSets = offeredAiDataSets((area) => isFeatureOn(flags.features, area));
  const access = dataAccess.access;
  // Unknown until read (or when the read failed): the server then decides (409).
  const needsData = access?.dataSets.length === 0;
  const showPersonalDetails = access?.showPersonalDetails ?? false;
  const sharedNames = access?.dataSets.map((set) => AI_DATA_SET_NAME[set]);
  const scrollToDataAccess = () =>
    scroll.current?.scrollTo({ y: dataAccessY.current, animated: glide });
  const goToConnectedApps = () => {
    setAppsOpen(true);
    scroll.current?.scrollTo({ y: connectedAppsY.current, animated: glide });
  };
  const approveFromRequest = async (id: string) => {
    setErrorAtTop(true);
    const ok = await connectedApps.approve(id);
    if (!ok) {
      setAppsOpen(true);
    }
    return ok;
  };
  // An approved app stages imports as a token with staging does. The section waits while Imports is
  // not open to this person, as on web.
  const canStage =
    isFeatureOn(flags.features, "imports") &&
    (tokens.some((tok) => tok.scopes.includes(WRITE_STAGE_SCOPE)) ||
      (connectedApps.apps ?? []).some((app) => app.status === "approved"));

  const handleCopy = async (text: string, done: string) => {
    const ok = await writer.copy(text);
    notify(ok ? done : AI_CONNECTIONS.clipboardFailed);
  };

  const handleConfirmRevoke = async (target: McpTokenItem) => {
    const ok = await data.revoke(target.id);
    if (ok) {
      notify(REVOKE_DIALOG.disconnectedToast);
    }
  };

  const handleCopySummary = async () => {
    // Names stay hidden unless the person shows them to AI and also turns the summary switch off.
    const markdown = await data.exportSummary(!showPersonalDetails || anonymizeSummary);
    if (markdown === null) {
      return;
    }
    const ok = await writer.copy(markdown, { sensitive: true });
    if (!ok) {
      data.setActionError(AI_CONNECTIONS.clipboardFailed);
      return;
    }
    setCopiedSummary(true);
    notify(CONTEXT_PACK.copiedToast);
    scheduleReset(setCopiedSummary, 2500);
  };

  return (
    <Screen
      edges={EDGES}
      keyboardAware
      onRefresh={async () => {
        dataAccess.reload();
        await Promise.all([data.refresh(), connectedApps.refresh()]);
      }}
      scrollRef={scroll}
      overlay={
        toast ? (
          <Toast
            key={toast.count}
            message={toast.message}
            placement="overlay"
            onGone={() => setToast(null)}
            testID="connect-ai-toast"
          />
        ) : null
      }
      testID="connect-ai"
    >
      {plusTagged ? (
        <StatusBadge label={PLAN.plusName} tone="info" testID="connect-ai-plus" />
      ) : null}
      <WaitingAppRequest
        apps={connectedApps.apps}
        needsData={needsData}
        sharedNames={sharedNames}
        sharesDetails={showPersonalDetails}
        onApprove={approveFromRequest}
        error={errorAtTop ? connectedApps.error : null}
        onGoToDataAccess={scrollToDataAccess}
        onGoToApps={goToConnectedApps}
        onNotify={notify}
      />
      {canStage || imports.waiting > 0 ? (
        <View style={styles.section} testID="connect-ai-imports">
          <CollapsibleSection
            defaultOpen
            title={IMPORTS_SECTION.title}
            description={importsLine}
            summary={importsLine}
            tile={{ name: "inbox", tone: "neutral" }}
            testID="connect-ai-imports-section"
          >
            <Card>
              <View style={styles.actionRow}>
                <Button
                  label={
                    imports.waiting > 0
                      ? WAITING_IMPORTS.action(imports.waiting)
                      : IMPORTS_SECTION.action
                  }
                  variant={imports.waiting > 0 ? "primary" : "outline"}
                  size="sm"
                  accessibilityRole="link"
                  testID="settings-imports-link"
                  onPress={onOpenImports}
                />
              </View>
            </Card>
          </CollapsibleSection>
        </View>
      ) : null}

      <AiDataAccessSection
        access={access}
        status={dataAccess.status}
        offeredSets={offeredSets}
        step={AI_APP_SETUP.stepLabel(1)}
        onSave={dataAccess.save}
        onReload={dataAccess.reload}
        onLayout={(event) => {
          dataAccessY.current = event.nativeEvent.layout.y;
        }}
      />

      {serverUrl ? (
        <AiAppSetup
          serverUrl={serverUrl}
          guideUrl={guideUrl}
          open={setupOpen ?? connectedApps.loadFailed}
          onOpenChange={setSetupOpen}
          onCopy={(text, done) => void handleCopy(text, done)}
          onOpenLink={(url) => void Linking.openURL(url)}
        />
      ) : null}

      <McpConnectedApps
        apps={connectedApps.apps}
        loadFailed={connectedApps.loadFailed}
        onReload={() => void connectedApps.refresh()}
        sharesDetails={showPersonalDetails}
        onApprove={(id) => {
          setErrorAtTop(false);
          return connectedApps.approve(id);
        }}
        onDisconnect={(id) => {
          setErrorAtTop(false);
          return connectedApps.disconnect(id);
        }}
        error={errorAtTop && connectedApps.error === RECENT_LOGIN ? null : connectedApps.error}
        needsData={needsData}
        sharedNames={sharedNames}
        step={AI_APP_SETUP.stepLabel(3)}
        open={appsOpen}
        onOpenChange={setAppsOpen}
        onGoToDataAccess={scrollToDataAccess}
        onLayout={(event) => {
          connectedAppsY.current = event.nativeEvent.layout.y;
        }}
        onNotify={notify}
      />

      {tokens.length > 0 ? (
        <View style={styles.section} testID="saved-tokens-card">
          <CollapsibleSection
            defaultOpen
            title={SAVED_TOKENS.title}
            description={SAVED_TOKENS.description}
            summary={SAVED_TOKENS.description}
            tile={{ name: "bot", tone: "neutral" }}
            testID="saved-tokens-section"
          >
            <Card>
              {data.revokeError ? (
                <InlineAlert message={data.revokeError} testID="mcp-revoke-error" />
              ) : null}
              <McpTokenList
                tokens={tokens}
                onDisconnect={(tok) => {
                  data.clearRevokeError();
                  setRevokeTarget(tok);
                }}
              />
            </Card>
          </CollapsibleSection>
        </View>
      ) : null}

      {/* The summary is of a real account's figures, which an example does not have. */}
      {example ? null : (
        <View style={styles.section} testID="offline-context-pack-card">
          <CollapsibleSection
            title={CONTEXT_PACK.title}
            description={CONTEXT_PACK.description}
            summary={CONTEXT_PACK.description}
            tile={{ name: "clipboard-copy", tone: "neutral" }}
            testID="context-pack"
          >
            <Card>
              {needsData ? (
                <Text color="secondary" testID="export-needs-data">
                  {EXPORT_NEEDS_DATA}
                </Text>
              ) : null}
              {data.actionError ? (
                <InlineAlert message={data.actionError} testID="summary-error" />
              ) : null}
              {showPersonalDetails ? (
                <Switch
                  label={CONTEXT_PACK.anonymizeLabel}
                  value={anonymizeSummary}
                  onValueChange={setAnonymizeSummary}
                  testID="mcp-anonymize-toggle"
                />
              ) : null}
              <View style={styles.actionRow}>
                <Button
                  label={copiedSummary ? CONTEXT_PACK.copied : CONTEXT_PACK.copySummary}
                  variant="outline"
                  size="sm"
                  pending={data.exporting}
                  disabled={data.exporting || needsData}
                  testID="copy-context-pack-btn"
                  onPress={() => void handleCopySummary()}
                />
              </View>
              <Text textStyle="body.sm" color="secondary" testID="context-pack-downloads-note">
                {CONTEXT_PACK.downloadsOnWebsite}
              </Text>
            </Card>
          </CollapsibleSection>
        </View>
      )}

      <ConfirmDialog
        visible={revokeTarget !== null}
        title={revokeTarget ? REVOKE_DIALOG.title(revokeTarget.name) : REVOKE_DIALOG.fallbackTitle}
        message={REVOKE_DIALOG.message}
        confirmLabel={REVOKE_DIALOG.confirm}
        tone="destructive"
        onConfirm={() => {
          const target = revokeTarget;
          setRevokeTarget(null);
          if (target) {
            void handleConfirmRevoke(target);
          }
        }}
        onCancel={() => setRevokeTarget(null)}
      />
    </Screen>
  );
}
