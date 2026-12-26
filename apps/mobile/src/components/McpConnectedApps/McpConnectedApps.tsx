import { RECENT_LOGIN } from "@flump/copy/conflict";
import {
  approveAppMessage,
  CONNECTED_APPS,
  connectedAppApproveTitle,
  connectedAppDisconnectTitle,
  connectedAppName,
  formatConnectedAppTime,
  GO_TO_DATA_ACCESS,
} from "@flump/copy/connectAi";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import type { McpConnection } from "../../data/mcpConnections";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./McpConnectedApps.styles";

/** What the section shows of a connection. */
export type McpConnectedApp = Pick<
  McpConnection,
  "id" | "clientId" | "clientName" | "status" | "createdAt" | "lastUsedAt"
>;

export interface McpConnectedAppsProps {
  /** Null while the first load is in flight. */
  apps: ReadonlyArray<McpConnectedApp> | null;
  /** The list could not be read: said with Try again, never as "no apps". */
  loadFailed?: boolean;
  onReload?: () => void;
  /** Each resolves true when done; false leaves the message in `error`. */
  onApprove: (id: string) => Promise<boolean>;
  onDisconnect: (id: string) => Promise<boolean>;
  /** A safe message from the last failed action, or null. */
  error: string | null;
  /** True holds back Approve with a line pointing at What AI can use. */
  needsData: boolean;
  /** The names of the data sets shared with AI, for the approve confirm; undefined until read. */
  sharedNames?: ReadonlyArray<string>;
  /** Whether names and details are shown to AI, said in the approve confirm. */
  sharesDetails?: boolean;
  /** Before the title: the set-up step this section is. */
  step?: string;
  onGoToDataAccess: () => void;
  /** Called with a toast line after an action succeeds. */
  onNotify: (message: string) => void;
  /** Open or closed, held by the screen, so the request above can open it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Where the section sits, so the request above can scroll to it. */
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
}

const STATUS_LABEL = {
  pending: CONNECTED_APPS.pending,
  approved: CONNECTED_APPS.approved,
  revoked: CONNECTED_APPS.revoked,
} as const;

/**
 * Connected apps (Connect AI, 21 Dec 2026), as web's `McpConnectedAppsCard`: the AI apps connected
 * by signing in with Flump. A waiting app is approved only after a confirm that names it and says
 * what it can read and that it may propose changes for review (owner, 24 Dec 2026). Disconnect asks
 * first.
 */
export function McpConnectedApps({
  apps,
  loadFailed = false,
  onReload,
  onApprove,
  onDisconnect,
  error,
  needsData,
  sharedNames,
  sharesDetails = false,
  step,
  onGoToDataAccess,
  onNotify,
  open,
  onOpenChange,
  onLayout,
  testID = "connected-apps-card",
}: McpConnectedAppsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [approveTarget, setApproveTarget] = useState<McpConnectedApp | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<McpConnectedApp | null>(null);

  const run = async (action: () => Promise<boolean>, toast: string) => {
    const ok = await action();
    if (ok) {
      onNotify(toast);
    }
  };

  return (
    <View style={styles.section} testID={testID} onLayout={onLayout}>
      <CollapsibleSection
        defaultOpen
        open={open}
        onOpenChange={onOpenChange}
        title={step ? `${step}: ${CONNECTED_APPS.title}` : CONNECTED_APPS.title}
        description={CONNECTED_APPS.description}
        summary={CONNECTED_APPS.description}
        tile={{ name: "shield-check", tone: "neutral" }}
        testID="connected-apps"
      >
        <Card>
          {error === RECENT_LOGIN ? (
            <SharingFailureNote failure="signInAgain" testID="connected-apps-error" />
          ) : error ? (
            <InlineAlert message={error} testID="connected-apps-error" />
          ) : null}

          {needsData && apps?.some((a) => a.status === "pending") ? (
            <View style={styles.notice} testID="connected-apps-needs-data">
              <Text color="secondary">{CONNECTED_APPS.needsData}</Text>
              <View style={styles.action}>
                <Button
                  label={GO_TO_DATA_ACCESS}
                  variant="outline"
                  size="sm"
                  testID="connected-apps-go-to-data-access"
                  onPress={onGoToDataAccess}
                />
              </View>
            </View>
          ) : null}

          {loadFailed ? (
            <View style={styles.notice} testID="connected-apps-failed">
              <Text color="secondary">{CONNECTED_APPS.loadFailed}</Text>
              <View style={styles.action}>
                <Button
                  label={CONNECTED_APPS.tryAgain}
                  variant="outline"
                  size="sm"
                  testID="connected-apps-retry"
                  onPress={() => onReload?.()}
                />
              </View>
            </View>
          ) : apps === null ? null : apps.length === 0 ? (
            <Text color="secondary" testID="connected-apps-empty">
              {CONNECTED_APPS.empty}
            </Text>
          ) : (
            <View
              accessibilityRole="list"
              accessibilityLabel={CONNECTED_APPS.listLabel}
              style={styles.list}
              testID="connected-apps-list"
            >
              {apps.map((app) => {
                const name = connectedAppName(app.clientName);
                return (
                  <View key={app.id} style={styles.row} testID={`connected-app-${app.id}`}>
                    <View style={styles.header}>
                      <Text textStyle="label.md" style={styles.name}>
                        {name}
                      </Text>
                      <StatusBadge
                        label={STATUS_LABEL[app.status]}
                        tone={app.status === "pending" ? "info" : "neutral"}
                      />
                    </View>
                    <Text tabular textStyle="body.sm" color="muted">
                      {`${CONNECTED_APPS.firstConnected} ${formatConnectedAppTime(app.createdAt)}`}
                    </Text>
                    <Text tabular textStyle="body.sm" color="muted">
                      {app.lastUsedAt
                        ? `${CONNECTED_APPS.lastUsed} ${formatConnectedAppTime(app.lastUsedAt)}`
                        : CONNECTED_APPS.notUsedYet}
                    </Text>
                    {app.status === "revoked" ? null : (
                      <View style={styles.actions}>
                        {app.status === "pending" ? (
                          <Button
                            label={CONNECTED_APPS.approve}
                            accessibilityLabel={`${CONNECTED_APPS.approve} ${name}`}
                            variant="primary"
                            size="sm"
                            disabled={needsData}
                            testID={`approve-app-${app.id}`}
                            onPress={() => setApproveTarget(app)}
                          />
                        ) : null}
                        <Button
                          label={CONNECTED_APPS.disconnect}
                          accessibilityLabel={`${CONNECTED_APPS.disconnect} ${name}`}
                          variant="dangerSubtle"
                          size="sm"
                          testID={`disconnect-app-${app.id}`}
                          onPress={() => setDisconnectTarget(app)}
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </Card>
      </CollapsibleSection>

      <ConfirmDialog
        visible={approveTarget !== null}
        title={connectedAppApproveTitle(connectedAppName(approveTarget?.clientName ?? null))}
        message={approveAppMessage(sharedNames, sharesDetails)}
        confirmLabel={CONNECTED_APPS.approveConfirm}
        tone="default"
        onConfirm={() => {
          const target = approveTarget;
          setApproveTarget(null);
          if (target) {
            void run(() => onApprove(target.id), CONNECTED_APPS.approvedToast);
          }
        }}
        onCancel={() => setApproveTarget(null)}
      />

      <ConfirmDialog
        visible={disconnectTarget !== null}
        title={connectedAppDisconnectTitle(connectedAppName(disconnectTarget?.clientName ?? null))}
        message={CONNECTED_APPS.disconnectMessage}
        confirmLabel={CONNECTED_APPS.disconnect}
        tone="destructive"
        onConfirm={() => {
          const target = disconnectTarget;
          setDisconnectTarget(null);
          if (target) {
            void run(() => onDisconnect(target.id), CONNECTED_APPS.disconnectedToast);
          }
        }}
        onCancel={() => setDisconnectTarget(null)}
      />
    </View>
  );
}
