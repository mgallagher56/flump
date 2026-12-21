import { formatImportDate } from "@flump/finance-engine/imports";
import { Link2 } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  PageSection,
  StatusBadge,
  Switch,
  useOptionalToast,
} from "@repo/ui";
import { useCallback, useState } from "react";
import type { FC } from "react";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import { AI_DATA_ACCESS_ANCHOR } from "../AiDataAccessCard/AiDataAccessCard";
import { setupLink } from "../McpConnectionCard/McpConnectionCard.styles";
import { appCell, appLabel, appList, appRow, appSwitch } from "./McpConnectedAppsCard.styles";

/** Where an AI app connected through Flump sign-in stands. */
type McpConnectedAppStatus = "pending" | "approved" | "revoked";

/** One AI app connected through Flump sign-in, as the card shows it. */
export interface McpConnectedApp {
  id: string;
  clientId: string;
  /** The app's name from its metadata, or the host it connects from; null when unknown. */
  clientName: string | null;
  status: McpConnectedAppStatus;
  allowProposals: boolean;
  /** When it first connected. */
  createdAt: string;
  lastUsedAt: string | null;
}

/**
 * The card's words, shared word for word with the phone's Connect AI screen
 * (connectAiCopyParity.test.tsx). Never mentions what an app may read beyond the data sets the
 * person shares.
 */
export const CONNECTED_APPS_COPY = {
  title: "Connected apps",
  description:
    "AI apps you connected by signing in with Flump. Each one reads nothing until you approve it here.",
  listLabel: "Connected apps",
  empty: "No apps connected yet.",
  unnamed: "Unnamed AI app",
  pending: "Waiting for approval",
  approved: "Approved",
  revoked: "Disconnected",
  firstConnected: "First connected",
  lastUsed: "Last used",
  notUsedYet: "Not used yet",
  approve: "Approve",
  disconnect: "Disconnect",
  proposalsLabel: "Let this app propose changes for you to review",
  approveConfirm: "Approve",
  approveMessage:
    'It can then read the data sets you share under "What AI can use". You can disconnect it here at any time.',
  approvedToast: "App approved",
  disconnectMessage:
    "It loses access straight away. If it connects again, it waits for your approval here.",
  disconnectedToast: "App disconnected",
  needsData: "Turn on at least one item in What AI can use before you approve an app.",
  approveFailed: "The app could not be approved. Try again in a moment.",
  disconnectFailed: "The app could not be disconnected. Try again in a moment.",
  updateFailed: "The change could not be saved. Try again in a moment.",
  changedElsewhere: "This app was changed somewhere else. The list has been refreshed.",
} as const;

/** The title of a confirm dialog: the action and the app's name. */
export const approveTitle = (name: string) => `Approve ${name}?`;
export const disconnectTitle = (name: string) => `Disconnect ${name}?`;

/** The only messages the card shows; anything else falls back to a fixed line. */
const SAFE_MESSAGES = new Set<string>([
  CONNECTED_APPS_COPY.needsData,
  CONNECTED_APPS_COPY.approveFailed,
  CONNECTED_APPS_COPY.disconnectFailed,
  CONNECTED_APPS_COPY.updateFailed,
  CONNECTED_APPS_COPY.changedElsewhere,
]);

/** The app's name as shown: its own name or host, else a fixed label. */
const appName = (app: Pick<McpConnectedApp, "clientName">) =>
  app.clientName ?? CONNECTED_APPS_COPY.unnamed;

const STATUS_LABEL: Record<McpConnectedAppStatus, string> = {
  pending: CONNECTED_APPS_COPY.pending,
  approved: CONNECTED_APPS_COPY.approved,
  revoked: CONNECTED_APPS_COPY.revoked,
};

/** The London calendar day of a moment, "21 Dec 2026", as the app shows it too. */
export const formatWhen = (iso: string) => formatImportDate(iso);

export interface McpConnectedAppsCardProps {
  /** Null while the first load is in flight. */
  apps: Array<McpConnectedApp> | null;
  onApprove: (id: string) => Promise<void>;
  onDisconnect: (id: string) => Promise<void>;
  onSetAllowProposals: (id: string, allowProposals: boolean) => Promise<void>;
  /**
   * Whether at least one data set is shared with AI. False holds back Approve with a line pointing
   * at What AI can use; undefined (not known yet) leaves it to the server (409).
   */
  sharesData?: boolean;
}

/** A positive toast through the app's ToastProvider; a no-op without one (isolated tests). */
const useNotify = () => {
  const toast = useOptionalToast()?.toast;
  return useCallback((title: string) => toast?.({ title, tone: "positive" }), [toast]);
};

/** The hook's message when it is one of the safe ones above, else the fallback. */
const safe = (error: unknown, fallback: string) =>
  error instanceof Error && SAFE_MESSAGES.has(error.message) ? error.message : fallback;

/**
 * Connected apps (Settings, Connect AI): the AI apps connected through Flump sign-in. Each new one
 * waits for approval, which asks first and names the app. An approved one can be let propose
 * changes for review (off by default), and any can be disconnected, which asks first.
 */
export const McpConnectedAppsCard: FC<McpConnectedAppsCardProps> = ({
  apps,
  onApprove,
  onDisconnect,
  onSetAllowProposals,
  sharesData,
}) => {
  const notify = useNotify();
  const [approveTarget, setApproveTarget] = useState<McpConnectedApp | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<McpConnectedApp | null>(null);
  const [pending, setPending] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const needsData = sharesData === false;
  const confirm = async (
    target: McpConnectedApp | null,
    action: (id: string) => Promise<void>,
    fallback: string,
    toast: string,
    close: () => void,
  ) => {
    if (!target) {
      return;
    }
    setPending(true);
    setDialogError(null);
    try {
      await action(target.id);
    } catch (error) {
      setDialogError(safe(error, fallback));
      return;
    } finally {
      setPending(false);
    }
    close();
    notify(toast);
  };

  const toggleProposals = async (app: McpConnectedApp, allowProposals: boolean) => {
    setSavingId(app.id);
    setRowError(null);
    try {
      await onSetAllowProposals(app.id, allowProposals);
    } catch (error) {
      setRowError(safe(error, CONNECTED_APPS_COPY.updateFailed));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <PageSection
      description={CONNECTED_APPS_COPY.description}
      headingId="connected-apps-heading"
      icon={Link2}
      id="connected-apps-card"
      title={CONNECTED_APPS_COPY.title}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        {rowError ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="connected-apps-error"
            id="connected-apps-error"
            role="alert"
          >
            {rowError}
          </p>
        ) : null}

        {needsData && apps?.some((a) => a.status === "pending") ? (
          <p
            className={statusText()}
            data-testid="connected-apps-needs-data"
            id="connected-apps-needs-data"
          >
            {CONNECTED_APPS_COPY.needsData}{" "}
            <a className={setupLink()} href={`#${AI_DATA_ACCESS_ANCHOR}`}>
              Go to What AI can use
            </a>
          </p>
        ) : null}

        {apps === null ? null : apps.length === 0 ? (
          <p className={statusText()} data-testid="connected-apps-empty" id="connected-apps-empty">
            {CONNECTED_APPS_COPY.empty}
          </p>
        ) : (
          <ul
            aria-label={CONNECTED_APPS_COPY.listLabel}
            className={appList()}
            data-testid="connected-apps-list"
            id="connected-apps-list"
          >
            {apps.map((app) => {
              const name = appName(app);
              return (
                <li
                  className={appRow()}
                  data-testid={`connected-app-${app.id}`}
                  id={`connected-app-${app.id}`}
                  key={app.id}
                >
                  <div className={appCell({ part: "name" })}>
                    <span className={appLabel()}>{name}</span>
                    <StatusBadge size="sm" variant={app.status === "pending" ? "info" : "neutral"}>
                      {STATUS_LABEL[app.status]}
                    </StatusBadge>
                  </div>
                  <div className={appCell({ part: "usage" })}>
                    <span>
                      {CONNECTED_APPS_COPY.firstConnected} {formatWhen(app.createdAt)}
                    </span>
                    <span>
                      {app.lastUsedAt
                        ? `${CONNECTED_APPS_COPY.lastUsed} ${formatWhen(app.lastUsedAt)}`
                        : CONNECTED_APPS_COPY.notUsedYet}
                    </span>
                  </div>
                  {app.status === "approved" ? (
                    <div className={appSwitch()}>
                      <Switch
                        checked={app.allowProposals}
                        data-testid={`connected-app-proposals-${app.id}`}
                        disabled={savingId === app.id}
                        id={`connected-app-proposals-${app.id}`}
                        label={CONNECTED_APPS_COPY.proposalsLabel}
                        onChange={(e) => void toggleProposals(app, e.target.checked)}
                      />
                    </div>
                  ) : null}
                  {app.status === "revoked" ? null : (
                    <div className={appCell({ part: "action" })}>
                      {app.status === "pending" ? (
                        <Button
                          aria-label={`${CONNECTED_APPS_COPY.approve} ${name}`}
                          data-testid={`approve-app-${app.id}`}
                          id={`approve-app-${app.id}`}
                          disabled={needsData}
                          size="sm"
                          type="button"
                          variant="primary"
                          onClick={() => {
                            setDialogError(null);
                            setApproveTarget(app);
                          }}
                        >
                          {CONNECTED_APPS_COPY.approve}
                        </Button>
                      ) : null}
                      <Button
                        aria-label={`${CONNECTED_APPS_COPY.disconnect} ${name}`}
                        data-testid={`disconnect-app-${app.id}`}
                        id={`disconnect-app-${app.id}`}
                        size="sm"
                        type="button"
                        variant="dangerSubtle"
                        onClick={() => {
                          setDialogError(null);
                          setDisconnectTarget(app);
                        }}
                      >
                        {CONNECTED_APPS_COPY.disconnect}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        scope="single"
        confirmLabel={CONNECTED_APPS_COPY.approveConfirm}
        description={CONNECTED_APPS_COPY.approveMessage}
        error={dialogError}
        id="approve-app-dialog"
        open={approveTarget !== null}
        pending={pending}
        pendingLabel="Approving"
        title={approveTitle(approveTarget ? appName(approveTarget) : CONNECTED_APPS_COPY.unnamed)}
        onConfirm={() =>
          confirm(
            approveTarget,
            onApprove,
            CONNECTED_APPS_COPY.approveFailed,
            CONNECTED_APPS_COPY.approvedToast,
            () => setApproveTarget(null),
          )
        }
        onOpenChange={(open) => {
          if (!open && !pending) {
            setApproveTarget(null);
          }
        }}
      />

      <ConfirmDialog
        scope="single"
        confirmLabel={CONNECTED_APPS_COPY.disconnect}
        description={CONNECTED_APPS_COPY.disconnectMessage}
        error={dialogError}
        id="disconnect-app-dialog"
        open={disconnectTarget !== null}
        pending={pending}
        pendingLabel="Disconnecting"
        title={disconnectTitle(
          disconnectTarget ? appName(disconnectTarget) : CONNECTED_APPS_COPY.unnamed,
        )}
        tone="danger"
        onConfirm={() =>
          confirm(
            disconnectTarget,
            onDisconnect,
            CONNECTED_APPS_COPY.disconnectFailed,
            CONNECTED_APPS_COPY.disconnectedToast,
            () => setDisconnectTarget(null),
          )
        }
        onOpenChange={(open) => {
          if (!open && !pending) {
            setDisconnectTarget(null);
          }
        }}
      />
    </PageSection>
  );
};
