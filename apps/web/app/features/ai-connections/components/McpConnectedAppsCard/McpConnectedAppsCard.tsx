import {
  CONNECTED_APPS,
  connectedAppDisconnectTitle,
  connectedAppName,
  formatConnectedAppTime,
} from "@flump/copy/connectAi";
import { Link2 } from "@flump/icons/web";
import { Button, Card, CollapsibleSection, ConfirmDialog, StatusBadge } from "@repo/ui";
import { useState } from "react";
import type { FC, ReactNode } from "react";
import { sectionCard, statusText } from "~/features/settings/settings.styles";
import { useNotify } from "../../useNotify";
import { AI_DATA_ACCESS_ANCHOR } from "../AiDataAccessCard/AiDataAccessCard";
import { ApproveAppDialog } from "../ApproveAppDialog/ApproveAppDialog";
import { LoadFailed } from "../LoadFailed/LoadFailed";
import { setupLink } from "../McpConnectionCard/McpConnectionCard.styles";
import { appCell, appDetails, appLabel, appList, appRow } from "./McpConnectedAppsCard.styles";

/** Where an AI app connected through Flump sign-in stands. */
type McpConnectedAppStatus = "pending" | "approved" | "revoked";

/** One AI app connected through Flump sign-in, as the card shows it. */
export interface McpConnectedApp {
  id: string;
  clientId: string;
  /** The app's name from its metadata, or the host it connects from; null when unknown. */
  clientName: string | null;
  status: McpConnectedAppStatus;
  /** When it first connected. */
  createdAt: string;
  lastUsedAt: string | null;
}

/** The card's words, shared with the phone's Connect AI screen. */
export const CONNECTED_APPS_COPY = CONNECTED_APPS;

const STATUS_LABEL: Record<McpConnectedAppStatus, string> = {
  pending: CONNECTED_APPS_COPY.pending,
  approved: CONNECTED_APPS_COPY.approved,
  revoked: CONNECTED_APPS_COPY.revoked,
};

/** The London calendar day of a moment, "21 Dec 2026", as the phone shows it too. */
export const formatWhen = formatConnectedAppTime;

export interface McpConnectedAppsCardProps {
  /** Null while the first load is in flight. */
  apps: Array<McpConnectedApp> | null;
  /** The list could not be read: said with Try again, never as "no apps". */
  loadFailed?: boolean;
  onReload?: () => void;
  onApprove: (id: string) => Promise<void>;
  onDisconnect: (id: string) => Promise<void>;
  /**
   * Whether at least one data set is shared with AI. False holds back Approve with a line pointing
   * at What AI can use; undefined (not known yet) leaves it to the server (409).
   */
  sharesData?: boolean;
  /** The names of the data sets shared with AI, said in the approve step. Unknown when left out. */
  sharedNames?: ReadonlyArray<string>;
  /** Whether names and details are shown to AI, said in the approve step. */
  sharesDetails?: boolean;
  /** Beside the heading: the set-up step this section is. */
  titleAddon?: ReactNode;
}

/**
 * Connected apps (Settings, Connect AI): the AI apps connected through Flump sign-in. Each new one
 * waits for approval, which names the app and says what it can read and that it may propose changes
 * for review (owner, 24 Dec 2026). Any can be disconnected, which asks first.
 */
export const McpConnectedAppsCard: FC<McpConnectedAppsCardProps> = ({
  apps,
  loadFailed = false,
  onReload,
  onApprove,
  onDisconnect,
  sharesData,
  sharedNames,
  sharesDetails,
  titleAddon,
}) => {
  const notify = useNotify();
  const [approveTarget, setApproveTarget] = useState<McpConnectedApp | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<McpConnectedApp | null>(null);
  const [pending, setPending] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const needsData = sharesData === false;
  const disconnect = async () => {
    if (!disconnectTarget) {
      return;
    }
    setPending(true);
    setDialogError(null);
    try {
      await onDisconnect(disconnectTarget.id);
    } catch {
      setDialogError(CONNECTED_APPS_COPY.disconnectFailed);
      return;
    } finally {
      setPending(false);
    }
    setDisconnectTarget(null);
    notify(CONNECTED_APPS_COPY.disconnectedToast);
  };

  return (
    <CollapsibleSection
      defaultOpen
      description={CONNECTED_APPS_COPY.description}
      headingId="connected-apps-heading"
      icon={Link2}
      id="connected-apps-card"
      title={CONNECTED_APPS_COPY.title}
      titleAddon={titleAddon}
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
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

        {loadFailed ? (
          <LoadFailed
            id="connected-apps-failed"
            message={CONNECTED_APPS_COPY.loadFailed}
            retryLabel={CONNECTED_APPS_COPY.tryAgain}
            onRetry={onReload}
          />
        ) : apps === null ? null : apps.length === 0 ? (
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
              const name = connectedAppName(app.clientName);
              return (
                <li
                  className={appRow()}
                  data-testid={`connected-app-${app.id}`}
                  id={`connected-app-${app.id}`}
                  key={app.id}
                >
                  <div className={appDetails()}>
                    <div className={appCell()}>
                      <span className={appLabel()}>{name}</span>
                      <StatusBadge
                        size="sm"
                        variant={app.status === "pending" ? "info" : "neutral"}
                      >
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
                  </div>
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
                          onClick={() => setApproveTarget(app)}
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

      <ApproveAppDialog
        app={approveTarget}
        sharedNames={sharedNames}
        sharesDetails={sharesDetails}
        onApprove={onApprove}
        onClose={() => setApproveTarget(null)}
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
        title={connectedAppDisconnectTitle(connectedAppName(disconnectTarget?.clientName ?? null))}
        tone="danger"
        onConfirm={disconnect}
        onOpenChange={(open) => {
          if (!open && !pending) {
            setDisconnectTarget(null);
          }
        }}
      />
    </CollapsibleSection>
  );
};
