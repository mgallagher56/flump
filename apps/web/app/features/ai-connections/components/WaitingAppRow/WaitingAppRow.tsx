import { WAITING_APP, CONNECTED_APPS } from "@flump/copy/connectAi";
import { Button, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import type { McpConnectedApp } from "../McpConnectedAppsCard/McpConnectedAppsCard";
import { waitingText } from "./WaitingAppRow.styles";

const CONNECT_AI_ROUTE = "/app/settings?tab=connect-ai";

export interface WaitingAppRowProps {
  /** The apps waiting for approval; nothing shows when there is none. */
  waiting: ReadonlyArray<Pick<McpConnectedApp, "clientName">>;
}

/**
 * Home's notice while an AI app waits for approval (owner, 24 December 2026): the AI app sends the
 * person back to Flump, so the way to approve it is on the first page they reach. Nothing while no
 * app waits, while the list loads, or when it could not be read.
 */
export const WaitingAppRow: FC<WaitingAppRowProps> = ({ waiting }) => {
  const [first] = waiting;
  if (!first) {
    return null;
  }
  return (
    <InlineAlert
      action={
        <Button asChild size="sm" variant="outline">
          <Link id="waiting-app-link" to={CONNECT_AI_ROUTE}>
            {WAITING_APP.action}
          </Link>
        </Button>
      }
      data-testid="waiting-app"
      id="waiting-app"
      title={WAITING_APP.heading}
      tone="info"
    >
      <p className={waitingText()}>
        {waiting.length === 1
          ? WAITING_APP.one(first.clientName ?? CONNECTED_APPS.unnamed)
          : WAITING_APP.many(waiting.length)}
      </p>
    </InlineAlert>
  );
};
