import { AI_DATA_SET_NAME, FEATURE_NAME, offeredAiDataSets } from "@flump/api-contract";
import { AI_APP_SETUP } from "@flump/copy/aiAppSetup";
import { CONNECTED_APPS, IMPORTS_SECTION } from "@flump/copy/connectAi";
import { WAITING_IMPORTS } from "@flump/copy/importsWaiting";
import { Inbox } from "@flump/icons/web";
import { Button, Card, CollapsibleSection, StatusBadge } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import { IMPORTS_ROUTE } from "~/components/navigation/navConfig";
import { sectionCard, tabStack } from "~/components/structure/sectionLayout.styles";
import { AiAppSetupCard } from "~/features/ai-connections/components/AiAppSetupCard/AiAppSetupCard";
import { AiDataAccessCard } from "~/features/ai-connections/components/AiDataAccessCard/AiDataAccessCard";
import { McpConnectedAppsCard } from "~/features/ai-connections/components/McpConnectedAppsCard/McpConnectedAppsCard";
import {
  McpConnectionCard,
  STAGE_SCOPE,
} from "~/features/ai-connections/components/McpConnectionCard/McpConnectionCard";
import { WaitingAppRequest } from "~/features/ai-connections/components/WaitingAppRequest/WaitingAppRequest";
import { useAiDataAccess } from "~/features/ai-connections/useAiDataAccess";
import { useMcpConnections } from "~/features/ai-connections/useMcpConnections";
import { useMcpTokens } from "~/features/ai-connections/useMcpTokens";
import { RouteErrorState } from "~/features/feedback/components/RouteErrorState/RouteErrorState";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { CONNECT_AI_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import { useExample } from "~/hooks/useExample";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useWaitingImports } from "~/hooks/useWaitingImports";
import { isFeatureOn } from "~/utils/rollout";
import { importsAction } from "./ConnectAiTab.styles";

const SIGN_IN_AGAIN = {
  message: RECENT_LOGIN_MESSAGE,
  action: <SignInAgainButton returnPath={CONNECT_AI_SETTINGS_PATH} />,
};

export interface ConnectAiTabProps {
  /** The public Connect AI page, linked from the set-up steps. */
  guideUrl?: string;
  /** The MCP server address an AI app connects to. Without it there are no steps to show. */
  serverUrl?: string;
}

/**
 * Connect AI (Settings): the request of an app that waits for approval, then Imports, once a connection may propose changes or an import waits.
 * Then connecting an AI app as three steps in page order (owner, 24 December 2026): what AI can use,
 * adding Flump in the AI app, and approving the app here. Then any tokens made before apps connected
 * by signing in only, and the summary export. Every section but What AI can use, which holds the one
 * AI access switch, closes to its heading; the set-up steps start closed once an app is approved.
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

const Step: FC<{ n: 1 | 2 | 3 }> = ({ n }) => (
  <StatusBadge size="sm" variant="neutral">
    {AI_APP_SETUP.stepLabel(n)}
  </StatusBadge>
);

/** The open tab: any approval request, the Imports link, the three set-up steps, then saved tokens and the summary. */
const ConnectAiContent: FC<ConnectAiTabProps> = ({ guideUrl, serverUrl }) => {
  const mcp = useMcpTokens();
  const connected = useMcpConnections({ messages: CONNECTED_APPS });
  const dataAccess = useAiDataAccess();
  const features = useRolloutFeatures();
  const isExample = useExample() !== null;
  // A set whose area is not open to this person is not offered, as a closed area's pages are hidden.
  const offeredSets = offeredAiDataSets((area) => isFeatureOn(features, area));
  const access = dataAccess.access;
  const sharedNames = access?.dataSets.map((set) => AI_DATA_SET_NAME[set]);
  // Unknown until read (or when the read failed): the server then decides (409).
  const sharesData = access ? access.dataSets.length > 0 : undefined;
  // Null until the apps are read or the person presses it: then it stays as it is, so approving an
  // app does not close the steps above and move the page.
  const [setupOpen, setSetupOpen] = useState<boolean | null>(null);
  if (setupOpen === null && connected.apps) {
    setSetupOpen(!connected.apps.some((app) => app.status === "approved"));
  }
  // Imports are reached from here once a connection may stage them.
  // The link waits while Imports is not open to this person (rollout flags).
  const canStage =
    isFeatureOn(features, "imports") &&
    ((mcp.tokens ?? []).some((t) => t.scopes.includes(STAGE_SCOPE)) ||
      (connected.apps ?? []).some((a) => a.status === "approved"));

  // An import can outlive the connection that prepared it.
  const waitingImports = useWaitingImports();
  const showsImports = canStage || waitingImports > 0;

  return (
    <div className={tabStack()} id="settings-connect-ai-tab" data-testid="settings-connect-ai-tab">
      <WaitingAppRequest
        apps={connected.apps}
        sharedNames={sharedNames}
        sharesData={sharesData}
        sharesDetails={access?.showPersonalDetails}
        onApprove={connected.approve}
      />

      {showsImports ? (
        <CollapsibleSection
          defaultOpen
          description={
            waitingImports > 0 ? WAITING_IMPORTS.line(waitingImports) : IMPORTS_SECTION.description
          }
          headingId="settings-imports-heading"
          icon={Inbox}
          id="settings-imports"
          title={IMPORTS_SECTION.title}
          tone="teal"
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
        </CollapsibleSection>
      ) : null}

      <AiDataAccessCard
        access={access}
        offeredSets={offeredSets}
        status={dataAccess.status}
        signInAgain={SIGN_IN_AGAIN}
        titleAddon={<Step n={1} />}
        onReload={dataAccess.reload}
        onSave={dataAccess.save}
      />

      {serverUrl ? (
        <AiAppSetupCard
          guideUrl={guideUrl}
          open={setupOpen ?? connected.loadFailed}
          serverUrl={serverUrl}
          titleAddon={<Step n={2} />}
          onOpenChange={setSetupOpen}
        />
      ) : null}

      <McpConnectedAppsCard
        apps={connected.apps}
        loadFailed={connected.loadFailed}
        sharedNames={sharedNames}
        sharesData={sharesData}
        onApprove={connected.approve}
        onDisconnect={connected.disconnect}
        onReload={connected.reload}
        sharesDetails={access?.showPersonalDetails}
        titleAddon={<Step n={3} />}
      />

      {/* Saved tokens and the summary to copy: an example has neither. */}
      {isExample ? null : (
        <McpConnectionCard
          initialTokens={mcp.tokens ?? []}
          // Remount once the saved tokens arrive, so the card starts from them.
          key={mcp.tokens ? "tokens-loaded" : "tokens-loading"}
          onFetchContextPack={mcp.contextPack}
          onReloadTokens={mcp.reload}
          onRevokeToken={mcp.revoke}
          tokensFailed={mcp.loadFailed}
          sharesData={sharesData}
          showPersonalDetails={access?.showPersonalDetails ?? false}
        />
      )}
    </div>
  );
};
