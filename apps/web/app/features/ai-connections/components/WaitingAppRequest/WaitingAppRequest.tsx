import {
  CONNECTED_APPS,
  connectedAppName,
  GO_TO_DATA_ACCESS,
  WAITING_APP,
} from "@flump/copy/connectAi";
import { Button, InlineAlert } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { AI_DATA_ACCESS_ANCHOR } from "../AiDataAccessCard/AiDataAccessCard";
import { ApproveAppDialog } from "../ApproveAppDialog/ApproveAppDialog";
import type { McpConnectedApp } from "../McpConnectedAppsCard/McpConnectedAppsCard";
import { waitingText } from "../WaitingAppRow/WaitingAppRow.styles";

export interface WaitingAppRequestProps {
  /** Every connected app; the request shows only while one waits. Null while they load. */
  apps: ReadonlyArray<McpConnectedApp> | null;
  /** False holds back Approve and points at What AI can use; undefined leaves it to the server. */
  sharesData?: boolean;
  sharedNames?: ReadonlyArray<string>;
  sharesDetails?: boolean;
  onApprove: (id: string) => Promise<void>;
}

/**
 * The approval request at the top of Connect AI (owner, 25 December 2026): the AI app sends the
 * person here, so the page opens with what they came to do. With several waiting it links to the
 * list, where the day each connected tells them apart.
 */
export const WaitingAppRequest: FC<WaitingAppRequestProps> = ({
  apps,
  sharesData,
  sharedNames,
  sharesDetails,
  onApprove,
}) => {
  const [target, setTarget] = useState<McpConnectedApp | null>(null);
  const waiting = (apps ?? []).filter((app) => app.status === "pending");
  const [first] = waiting;
  const several = waiting.length > 1;
  const needsData = sharesData === false;

  return (
    <>
      {first ? (
        <InlineAlert
          action={
            needsData ? (
              <Button asChild size="sm" variant="outline">
                <a href={`#${AI_DATA_ACCESS_ANCHOR}`} id="waiting-app-choose-data">
                  {GO_TO_DATA_ACCESS}
                </a>
              </Button>
            ) : several ? (
              <Button asChild size="sm" variant="outline">
                <a href="#connected-apps-card" id="waiting-app-see-all">
                  {WAITING_APP.seeAll}
                </a>
              </Button>
            ) : (
              <Button
                aria-label={`${CONNECTED_APPS.approve} ${connectedAppName(first.clientName)}`}
                id="waiting-app-approve"
                size="sm"
                type="button"
                variant="primary"
                onClick={() => setTarget(first)}
              >
                {CONNECTED_APPS.approve}
              </Button>
            )
          }
          data-testid="waiting-app-request"
          id="waiting-app-request"
          title={WAITING_APP.heading}
          tone="info"
        >
          <p className={waitingText()}>
            {several
              ? WAITING_APP.many(waiting.length)
              : WAITING_APP.one(connectedAppName(first.clientName))}{" "}
            {needsData ? CONNECTED_APPS.needsData : several ? null : WAITING_APP.check}
          </p>
        </InlineAlert>
      ) : null}
      <ApproveAppDialog
        app={target}
        sharedNames={sharedNames}
        sharesDetails={sharesDetails}
        onApprove={onApprove}
        onClose={() => setTarget(null)}
      />
    </>
  );
};
