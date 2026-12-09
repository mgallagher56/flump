import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { useScreenCaptureGuard } from "../../auth/SessionProvider";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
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
import {
  AI_CONNECTIONS,
  CONTEXT_PACK,
  HOW_TO_CONNECT,
  IMPORTS_SECTION,
  REVOKE_DIALOG,
  TOKEN_BANNER,
  TOKEN_EXPIRY_DAYS,
  TOKEN_FORM,
  TOKENS_UNAVAILABLE,
} from "../../copy/connectAi";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { WRITE_STAGE_SCOPE } from "../../data/mcpTokens";
import type { McpTokenExpiryDays, McpTokenItem } from "../../data/mcpTokens";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { createDeviceClipboard } from "../../device/clipboard";
import type { ClipboardWriter } from "../../device/clipboard";
import { useConnectAi } from "../../features/ai-connections/useConnectAi";
import type { WebLink } from "../../navigation/shell";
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
  importsLink: WebLink;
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
 * revoke via `ConfirmDialog`), setup steps, Imports link when staging is enabled, and copying a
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
  importsLink,
  clipboard,
  subscribeBlur,
}: ConnectAiProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const writer = useMemo(() => clipboard ?? createDeviceClipboard(), [clipboard]);
  const screenCaptureGuard = useScreenCaptureGuard();
  const data = useConnectAi({ online: !offline, subscribeBlur });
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
  const canStage = tokens.some((tok) => tok.scopes.includes(WRITE_STAGE_SCOPE));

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
    const markdown = await data.exportSummary(anonymizeSummary);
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
      onRefresh={data.refresh}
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
            <McpTokenBanner
              token={data.newlyCreatedToken}
              copied={copiedToken}
              onCopy={() => void handleCopyToken(data.newlyCreatedToken ?? "")}
            />
          ) : null}

          {tokensUnavailable ? (
            <Text color="secondary" testID="token-creation-unavailable">
              {TOKENS_UNAVAILABLE}
            </Text>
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

      {canStage ? (
        <View style={styles.section} testID="connect-ai-imports">
          <SectionHeader
            title={IMPORTS_SECTION.title}
            description={IMPORTS_SECTION.description}
            tile={{ name: "inbox", tone: "neutral" }}
            testID="connect-ai-imports-header"
          />
          <Card>
            <View style={styles.actionRow}>
              <Button
                label={importsLink.exact ? IMPORTS_SECTION.action : OPEN_FLUMP_WEBSITE}
                accessibilityLabel={websiteButtonName(importsLink, IMPORTS_SECTION.action)}
                variant="outline"
                size="sm"
                accessibilityRole="link"
                testID="settings-imports-link"
                onPress={() => void Linking.openURL(importsLink.url)}
              />
            </View>
          </Card>
        </View>
      ) : null}

      <View style={styles.section} testID="offline-context-pack-card">
        <SectionHeader
          title={CONTEXT_PACK.title}
          description={CONTEXT_PACK.description}
          tile={{ name: "clipboard-copy", tone: "neutral" }}
          testID="context-pack-header"
        />
        <Card>
          <Switch
            label={CONTEXT_PACK.anonymizeLabel}
            value={anonymizeSummary}
            onValueChange={setAnonymizeSummary}
            testID="mcp-anonymize-toggle"
          />
          <View style={styles.actionRow}>
            <Button
              label={copiedSummary ? CONTEXT_PACK.copied : CONTEXT_PACK.copySummary}
              variant="secondary"
              size="sm"
              pending={data.exporting}
              disabled={data.exporting}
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
        onCancel={() => {
          if (!data.revoking) {
            setRevokeTarget(null);
          }
        }}
      />
    </Screen>
  );
}
