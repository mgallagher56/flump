import { RECENT_LOGIN } from "@flump/copy/conflict";
import {
  approveAppMessage,
  CONNECTED_APPS,
  connectedAppApproveTitle,
  connectedAppName,
  GO_TO_DATA_ACCESS,
  WAITING_APP,
} from "@flump/copy/connectAi";
import { useState } from "react";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import type { McpConnectedApp } from "../McpConnectedApps/McpConnectedApps";
import { SharingFailureNote } from "../SharingFailureNote/SharingFailureNote";
import { Text } from "../Text/Text";

export interface WaitingAppRequestProps {
  /** Every connected app; the request shows only while one waits. Null while they load. */
  apps: ReadonlyArray<McpConnectedApp> | null;
  /** True holds back Approve and points at What AI can use. */
  needsData: boolean;
  sharedNames?: ReadonlyArray<string>;
  sharesDetails?: boolean;
  /** Resolves true when done, false when it failed. */
  onApprove: (id: string) => Promise<boolean>;
  /** Why the last action failed, or null: shown here only after approving here failed. */
  error: string | null;
  onGoToDataAccess: () => void;
  onGoToApps: () => void;
  /** Called with a toast line once the app is approved. */
  onNotify: (message: string) => void;
}

/**
 * The approval request at the top of Connect AI (owner, 25 December 2026), as web's
 * `WaitingAppRequest`. With several waiting it goes to the list, where the day each connected tells
 * them apart.
 */
export function WaitingAppRequest({
  apps,
  needsData,
  sharedNames,
  sharesDetails = false,
  onApprove,
  error,
  onGoToDataAccess,
  onGoToApps,
  onNotify,
}: WaitingAppRequestProps) {
  // Ids, so neither outlives the app it is about once that app no longer waits.
  const [targetId, setTargetId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const waiting = (apps ?? []).filter((app) => app.status === "pending");
  const [first] = waiting;
  if (!first) {
    return null;
  }
  const target = waiting.find((app) => app.id === targetId);
  const name = connectedAppName(first.clientName);
  const several = waiting.length > 1;

  const approve = async (id: string) => {
    setFailedId(null);
    if (await onApprove(id)) {
      onNotify(CONNECTED_APPS.approvedToast);
    } else {
      setFailedId(id);
    }
  };

  return (
    <Card testID="waiting-app-request">
      <Text accessibilityRole="header" textStyle="heading.sm">
        {WAITING_APP.heading}
      </Text>
      <Text tabular color="secondary">
        {several ? WAITING_APP.many(waiting.length) : WAITING_APP.one(name)}
      </Text>
      {needsData || !several ? (
        <Text color="secondary">{needsData ? CONNECTED_APPS.needsData : WAITING_APP.check}</Text>
      ) : null}
      {error === RECENT_LOGIN && failedId === first.id ? (
        <SharingFailureNote failure="signInAgain" testID="waiting-app-request-error" />
      ) : error && failedId === first.id ? (
        // The section below, opened by the screen, reads the same failure out and gives the tap.
        <InlineAlert
          announce={false}
          haptic={false}
          message={error}
          testID="waiting-app-request-error"
        />
      ) : null}
      {needsData ? (
        <Button
          label={GO_TO_DATA_ACCESS}
          variant="outline"
          testID="waiting-app-choose-data"
          onPress={onGoToDataAccess}
        />
      ) : several ? (
        <Button
          label={WAITING_APP.seeAll}
          variant="outline"
          testID="waiting-app-see-all"
          onPress={onGoToApps}
        />
      ) : (
        <Button
          label={CONNECTED_APPS.approve}
          accessibilityLabel={`${CONNECTED_APPS.approve} ${name}`}
          testID="waiting-app-approve"
          onPress={() => setTargetId(first.id)}
        />
      )}
      <ConfirmDialog
        visible={target !== undefined}
        title={connectedAppApproveTitle(connectedAppName(target?.clientName ?? null))}
        message={approveAppMessage(sharedNames, sharesDetails)}
        confirmLabel={CONNECTED_APPS.approveConfirm}
        tone="default"
        onConfirm={() => {
          setTargetId(null);
          if (target) {
            void approve(target.id);
          }
        }}
        onCancel={() => setTargetId(null)}
      />
    </Card>
  );
}
