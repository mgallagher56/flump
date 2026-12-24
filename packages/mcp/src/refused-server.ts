import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { ConnectionNotApprovedError } from "./auth/token-verifier.js";
import type { AuthorizationError } from "./auth/token-verifier.js";
import { SERVER_VERSION } from "./server.js";

/** The one tool a connection waiting for approval is offered. */
export const WAITING_TOOL = "approve_connection_in_flump";
/** The one tool a caller refused for any other reason is offered. */
export const REFUSED_TOOL = "why_flump_is_not_available";

/**
 * The server for a genuine caller that may not use Flump now: an app waiting for approval, no Flump
 * Plus, updated terms to read, too many connections. It completes the handshake, because an app
 * whose handshake is refused reports a broken server and never shows the reason (24 Dec 2026). It
 * takes only the refusal: no token, no data provider, none of Flump's tools, prompts or resources.
 * A call to any tool name gets the reason, because an app may still hold an earlier list.
 */
export function createRefusedMcpServer(refusal: AuthorizationError): Server {
  const { message } = refusal;
  const waiting = refusal instanceof ConnectionNotApprovedError;
  const server = new Server(
    { name: "flump-finance-mcp", version: SERVER_VERSION },
    { capabilities: { tools: {} }, instructions: message },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: waiting ? WAITING_TOOL : REFUSED_TOOL,
        title: waiting ? "Approve this connection in Flump" : "Why Flump is not available",
        description: `Flump shares nothing with this app at the moment. Tell the person: ${message}`,
        inputSchema: { type: "object" as const, properties: {} },
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
    ],
  }));
  server.setRequestHandler(CallToolRequestSchema, async () => ({
    isError: true,
    content: [{ type: "text" as const, text: message }],
  }));
  // The SDK leaves a cancelled request unanswered, which would hold the response open.
  server.removeNotificationHandler("notifications/cancelled");
  return server;
}
