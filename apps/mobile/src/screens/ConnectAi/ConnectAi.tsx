import { offeredAiDataSets } from "@flump/api-contract";
import {
  AI_CONNECTIONS,
  AI_DATA_ACCESS,
  CONTEXT_PACK,
  DATA_ACCESS_REQUIRED,
  EXPORT_NEEDS_DATA,
  GO_TO_DATA_ACCESS,
  HOW_TO_CONNECT,
  IMPORTS_SECTION,
  REVOKE_DIALOG,
  TOKEN_BANNER,
  TOKEN_EXPIRY_DAYS,
  TOKEN_FORM,
  TOKENS_UNAVAILABLE,
} from "@flump/copy/connectAi";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Linking, View } from "react-native";
import type { ScrollViewInstance, ViewInstance } from "react-native";
import { useScreenCaptureGuard } from "../../auth/SessionProvider";
import { AiDataAccessSection } from "../../components/AiDataAccessSection/AiDataAccessSection";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { McpConnectedApps } from "../../components/McpConnectedApps/McpConnectedApps";
import { McpSetupSteps } from "../../components/McpSetupSteps/McpSetupSteps";
import { McpTokenBanner } from "../../components/McpTokenBanner/McpTokenBanner";
import { McpTokenForm } from "../../components/McpTokenForm/McpTokenForm";
import type { McpExpiryOptionValue } from "../../components/McpTokenForm/McpTokenForm";
import { McpTokenList } from "../../components/McpTokenList/McpTokenList";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Switch } from "../../components/Switch/Switch";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { isFeatureOn, useFeaturesRead } from "../../data/features";
import { useWaitingImports } from "../../data/imports";
import { WRITE_STAGE_SCOPE } from "../../data/mcpTokens";
import type { McpTokenExpiryDays, McpTokenItem } from "../../data/mcpTokens";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { trackAppEvent } from "../../data/visitCounting";
import { createDeviceClipboard } from "../../device/clipboard";
import type { ClipboardWriter } from "../../device/clipboard";
import { useAiDataAccess } from "../../features/ai-connections/useAiDataAccess";
import { useConnectAi } from "../../features/ai-connections/useConnectAi";
import { useMcpConnections } from "../../features/ai-connections/useMcpConnections";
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
  /** Injected blur subscription for tests; defaults to React Navigation's blur listener. */
  subscribeBlur?: (listener: () => void) => () => void;
}

interface ToastState {
  message: string;
  count: number;
}

/**
 * Connect AI screen (E12 S16, plan 9.10j): manages MCP connection tokens (list, create shown once,
 * revoke via `ConfirmDialog`), apps connected by signing in (approve, disconnect, proposals switch;
 * 21 Dec 2026), setup steps, Imports link when staging is enabled, and copying a
 * summary for any AI assistant. Never wrapped in `OfflineReading` and never cached offline.
 * Holds `"oneTimeToken"` in the shared screen capture guard while a newly created raw token is on
 * screen (E12 S18 ruling 5).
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
  subscribeBlur,
}: ConnectAiProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writer = useMemo(() => clipboard ?? createDeviceClipboard(), [clipboard]);
  const screenCaptureGuard = useScreenCaptureGuard();
  const data = useConnectAi({ online: !offline, subscribeBlur });
  const dataAccess = useAiDataAccess({ online: !offline });
  const connectedApps = useMcpConnections({ online: !offline });
  const flags = useFeaturesRead({ enabled: !offline });
  const imports = useWaitingImports({ features: flags.features, online: !offline });
  const scroll = useRef<ScrollViewInstance>(null);
  const dataAccessY = useRef(0);
  const tokenBanner = useRef<ViewInstance>(null);
  const motion = useMotionPreference();
  const glide = !motion.system && !motion.chosen;
  const skeleton = useDelayedLoading(data.loading && data.tokens === null);

  // Held whenever the raw token is in memory, whatever the screen shows around it. A layout effect,
  // so the hold is asked for before the frame that first shows the token is drawn; the native
  // FLAG_SECURE call it starts is still asynchronous, so it may land a frame or so after that.
  const tokenOnScreen = data.newlyCreatedToken !== null;

  useLayoutEffect(() => {
    if (!screenCaptureGuard || !tokenOnScreen) {
      return;
    }
    screenCaptureGuard.hold("oneTimeToken");
    return () => {
      screenCaptureGuard.release("oneTimeToken");
    };
  }, [screenCaptureGuard, tokenOnScreen]);

  // The banner lands above the form, and the form then closes, so on a phone its title and "Copy it
  // now" were left under the page header. Each new token brings its banner to the top, once:
  // `glides` is read as it is then, so a change of the motion setting scrolls nothing.
  const newToken = data.newlyCreatedToken;
  const glides = useRef(glide);
  useEffect(() => {
    glides.current = glide;
  }, [glide]);
  const roomAbove = theme.spacing["4"];
  useEffect(() => {
    const content = scroll.current?.getInnerViewRef?.();
    if (newToken === null || !content) {
      return;
    }
    tokenBanner.current?.measureLayout(
      content,
      (_x, y) =>
        scroll.current?.scrollTo({ y: Math.max(0, y - roomAbove), animated: glides.current }),
      () => {},
    );
  }, [newToken, roomAbove]);

  const [showForm, setShowForm] = useState(false);
  const [tokenName, setTokenName] = useState<string>(TOKEN_FORM.defaultName);
  const [expirySelection, setExpirySelection] = useState<McpExpiryOptionValue>("90");
  const [allowStaging, setAllowStaging] = useState(false);

  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [anonymizeSummary, setAnonymizeSummary] = useState(true);
  const [revokeTarget, setRevokeTarget] = useState<McpTokenItem | null>(null);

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
  const tokensUnavailable = data.loadProblem === "tokensUnavailable";
  // A set whose area is not open to this person is not offered, as a closed area's pages are hidden.
  // With the flags unknown, every set is offered (the backend holds the truth).
  const offeredSets = offeredAiDataSets((area) => isFeatureOn(flags.features, area));
  const access = dataAccess.access;
  // Unknown until read (or when the read failed): the server then decides (409).
  const needsData = access?.dataSets.length === 0;
  const showPersonalDetails = access?.showPersonalDetails ?? false;
  const scrollToDataAccess = () =>
    scroll.current?.scrollTo({ y: dataAccessY.current, animated: glide });
  // An approved app allowed to propose changes stages imports as a token with staging does.
  const canStage =
    tokens.some((tok) => tok.scopes.includes(WRITE_STAGE_SCOPE)) ||
    (connectedApps.apps ?? []).some((app) => app.status === "approved" && app.allowProposals);

  const handleCopyToken = async (token: string) => {
    const ok = await writer.copy(token, { sensitive: true });
    if (!ok) {
      data.setActionError(AI_CONNECTIONS.clipboardFailed);
      return;
    }
    setCopiedToken(true);
    notify(TOKEN_BANNER.copiedToast);
    scheduleReset(setCopiedToken, 2000);
  };

  const handleCopyServerUrl = async () => {
    if (!serverUrl) {
      return;
    }
    const ok = await writer.copy(serverUrl);
    if (!ok) {
      data.setActionError(AI_CONNECTIONS.clipboardFailed);
      return;
    }
    notify(HOW_TO_CONNECT.addressCopiedToast);
  };

  const handleCreate = async () => {
    const trimmed = tokenName.trim();
    if (!trimmed) {
      return;
    }
    const expiryDays: McpTokenExpiryDays =
      TOKEN_EXPIRY_DAYS.find((d) => String(d) === expirySelection) ?? 90;
    const ok = await data.create({ name: trimmed, expiryDays, allowStaging });
    if (ok) {
      setShowForm(false);
      setAllowStaging(false);
      setCopiedToken(false);
    }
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
            testID="connect-ai-toast"
          />
        ) : null
      }
      testID="connect-ai"
    >
      {canStage || imports.waiting > 0 ? (
        <View style={styles.section} testID="connect-ai-imports">
          <SectionHeader
            title={IMPORTS_SECTION.title}
            description={
              imports.waiting > 0
                ? WAITING_IMPORTS.line(imports.waiting)
                : IMPORTS_SECTION.description
            }
            tile={{ name: "inbox", tone: "neutral" }}
            testID="connect-ai-imports-header"
          />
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
        </View>
      ) : null}

      <AiDataAccessSection
        access={access}
        status={dataAccess.status}
        offeredSets={offeredSets}
        onSave={dataAccess.save}
        onSaved={() => notify(AI_DATA_ACCESS.saved)}
        onReload={dataAccess.reload}
        onLayout={(event) => {
          dataAccessY.current = event.nativeEvent.layout.y;
        }}
      />

      <McpConnectedApps
        apps={connectedApps.apps}
        onApprove={connectedApps.approve}
        onDisconnect={connectedApps.disconnect}
        onSetAllowProposals={connectedApps.setAllowProposals}
        error={connectedApps.error}
        needsData={needsData}
        onGoToDataAccess={scrollToDataAccess}
        onNotify={notify}
      />

      <View style={styles.section} testID="ai-connections-card">
        <SectionHeader
          title={AI_CONNECTIONS.heading}
          description={AI_CONNECTIONS.description}
          tile={{ name: "bot", tone: "neutral" }}
          testID="ai-connections-header"
        />
        <Card>
          <View style={styles.facts} testID="ai-connection-facts">
            {AI_CONNECTIONS.facts.map((fact) => (
              <View key={fact} style={styles.factRow}>
                {/* Decorative: hidden from screen readers, as Button hides its spinner. */}
                <Text
                  textStyle="body.sm"
                  color="secondary"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  testID="ai-connection-fact-bullet"
                >
                  •
                </Text>
                <Text tabular textStyle="body.sm" color="secondary" style={styles.factText}>
                  {fact}
                </Text>
              </View>
            ))}
          </View>

          {data.actionError ? (
            <InlineAlert message={data.actionError} testID="mcp-token-error" />
          ) : null}

          {data.newlyCreatedToken ? (
            <View ref={tokenBanner} testID="new-token-place">
              <McpTokenBanner
                token={data.newlyCreatedToken}
                copied={copiedToken}
                onCopy={() => void handleCopyToken(data.newlyCreatedToken ?? "")}
              />
            </View>
          ) : null}

          {tokensUnavailable ? (
            <Text color="secondary" testID="token-creation-unavailable">
              {TOKENS_UNAVAILABLE}
            </Text>
          ) : needsData ? (
            <View style={styles.notice} testID="token-needs-data">
              <Text color="secondary">{DATA_ACCESS_REQUIRED}</Text>
              <View style={styles.actionRow}>
                <Button
                  label={GO_TO_DATA_ACCESS}
                  variant="outline"
                  size="sm"
                  testID="go-to-data-access"
                  onPress={scrollToDataAccess}
                />
              </View>
            </View>
          ) : !showForm ? (
            <View style={styles.actionRow}>
              <Button
                label={AI_CONNECTIONS.createTrigger}
                variant="primary"
                size="sm"
                testID="generate-token-trigger"
                onPress={() => setShowForm(true)}
              />
            </View>
          ) : (
            <McpTokenForm
              name={tokenName}
              onChangeName={setTokenName}
              expiryDays={expirySelection}
              onChangeExpiryDays={setExpirySelection}
              allowStaging={allowStaging}
              onChangeAllowStaging={setAllowStaging}
              creating={data.creating}
              onSubmit={() => void handleCreate()}
              onCancel={() => setShowForm(false)}
            />
          )}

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

          <McpSetupSteps
            serverUrl={serverUrl}
            guideUrl={guideUrl}
            onCopyServerUrl={() => void handleCopyServerUrl()}
            onOpenGuide={guideUrl ? () => void Linking.openURL(guideUrl) : undefined}
          />
        </Card>
      </View>

      <View style={styles.section} testID="offline-context-pack-card">
        <SectionHeader
          title={CONTEXT_PACK.title}
          description={CONTEXT_PACK.description}
          tile={{ name: "clipboard-copy", tone: "neutral" }}
          testID="context-pack-header"
        />
        <Card>
          {needsData ? (
            <Text color="secondary" testID="export-needs-data">
              {EXPORT_NEEDS_DATA}
            </Text>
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
      </View>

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
