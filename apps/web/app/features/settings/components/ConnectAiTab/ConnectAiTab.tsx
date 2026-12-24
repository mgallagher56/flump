import { FEATURE_NAME, offeredAiDataSets } from "@flump/api-contract";
import { IMPORTS_SECTION } from "@flump/copy/connectAi";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { Inbox } from "@flump/icons/web";
import { Button, Card, PageSection } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { IMPORTS_ROUTE } from "~/components/navigation/navConfig";
import { AiDataAccessCard } from "~/features/ai-connections/components/AiDataAccessCard/AiDataAccessCard";
import { McpConnectedAppsCard } from "~/features/ai-connections/components/McpConnectedAppsCard/McpConnectedAppsCard";
import {
  McpConnectionCard,
  STAGE_SCOPE,
} from "~/features/ai-connections/components/McpConnectionCard/McpConnectionCard";
import { useAiDataAccess } from "~/features/ai-connections/useAiDataAccess";
import { useMcpConnections } from "~/features/ai-connections/useMcpConnections";
import { useMcpTokens } from "~/features/ai-connections/useMcpTokens";
import { RouteErrorState } from "~/features/feedback/components/RouteErrorState/RouteErrorState";
import { sectionCard, tabStack } from "~/features/settings/settings.styles";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import { isFeatureOn } from "~/utils/rollout";
import { importsAction } from "./ConnectAiTab.styles";

export interface ConnectAiTabProps {
  /** The public Connect AI page, linked from the card's "How to connect" steps. */
  guideUrl?: string;
  /** The MCP server address shown in the card's steps. */
  serverUrl?: string;
}

/**
 * Connect AI (Settings): what AI can use (the data sets shared and whether names are shown), the
 * AI apps connected by signing in with Flump (each approved here first), the tokens an AI assistant
 * connects with, the summary export, and the Imports a connection has prepared for review.
 */
export const ConnectAiTab: FC<ConnectAiTabProps> = (props) => {
  const features = useRolloutFeatures();
  // Not open to this person yet (rollout flags): the tab says so, as a closed area's page does,
  // and reads nothing (the backend refuses Connect AI's routes while it is closed).
  if (!isFeatureOn(features, "connectAi")) {
    return (
      <div
        className={tabStack()}
        id="settings-connect-ai-tab"
        data-testid="settings-connect-ai-tab"
      >
        <RouteErrorState
          comingSoonArea={FEATURE_NAME.connectAi}
          headingLevel="h2"
          kind="not-found"
          primaryHref="/"
          primaryLabel="Back to home"
        />
      </div>
    );
  }
  return <ConnectAiContent {...props} />;
};

/** The open tab: what AI can use, the tokens, the setup guide and the Imports link. */
const ConnectAiContent: FC<ConnectAiTabProps> = ({ guideUrl, serverUrl }) => {
  const mcp = useMcpTokens();
  const connected = useMcpConnections();
  const dataAccess = useAiDataAccess();
  const features = useRolloutFeatures();
  // A set whose area is not open to this person is not offered, as a closed area's pages are hidden.
  const offeredSets = offeredAiDataSets((area) => isFeatureOn(features, area));
  const access = dataAccess.access;
  // Imports are reached from here once a connection may stage them (owner-only rollout: a user who
  // cannot mint such a token never sees the link).
  // The link waits while Imports is not open to this person (rollout flags).
  const canStage =
    isFeatureOn(features, "imports") &&
    ((mcp.tokens ?? []).some((t) => t.scopes.includes(STAGE_SCOPE)) ||
      (connected.apps ?? []).some((a) => a.status === "approved" && a.allowProposals));

  // An import can outlive the connection that prepared it.
  const waitingImports = useWaitingImports();
  const showsImports = canStage || waitingImports > 0;

  return (
    <div className={tabStack()} id="settings-connect-ai-tab" data-testid="settings-connect-ai-tab">
      {showsImports ? (
        <PageSection
          description={
            waitingImports > 0 ? WAITING_IMPORTS.line(waitingImports) : IMPORTS_SECTION.description
          }
          headingId="settings-imports-heading"
          icon={Inbox}
          id="settings-imports"
          title={IMPORTS_SECTION.title}
          tone="neutral"
        >
          <Card grain="standard" className={sectionCard()}>
            <div className={importsAction()}>
              <Button asChild size="sm" variant="outline">
                <Link
                  data-testid="settings-imports-link"
                  to={IMPORTS_ROUTE}
                  id="settings-imports-link"
                >
                  {IMPORTS_SECTION.action}
                </Link>
              </Button>
            </div>
          </Card>
        </PageSection>
      ) : null}

      <AiDataAccessCard
        access={access}
        offeredSets={offeredSets}
        status={dataAccess.status}
        onReload={dataAccess.reload}
        onSave={dataAccess.save}
      />

      <McpConnectedAppsCard
        apps={connected.apps}
        sharesData={access ? access.dataSets.length > 0 : undefined}
        onApprove={connected.approve}
        onDisconnect={connected.disconnect}
        onSetAllowProposals={connected.setAllowProposals}
      />

      <McpConnectionCard
        initialTokens={mcp.tokens ?? []}
        // Remount once the saved tokens arrive, so the card starts from them.
        key={mcp.tokens ? "tokens-loaded" : "tokens-loading"}
        onFetchContextPack={mcp.contextPack}
        onGenerateToken={mcp.create}
        onRevokeToken={mcp.revoke}
        guideUrl={guideUrl}
        serverUrl={serverUrl}
        // Unknown until read (or when the read failed): the server then decides (409).
        sharesData={access ? access.dataSets.length > 0 : undefined}
        showPersonalDetails={access?.showPersonalDetails ?? false}
      />
    </div>
  );
};
