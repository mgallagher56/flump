# Runbook: sign-in connections for Claude and ChatGPT (MCP OAuth with WorkOS AuthKit)

Owner decision, 20 December 2026: people can connect Claude and ChatGPT to Flump by signing in, not only by pasting a token. WorkOS AuthKit is the authorization server; Flump's `/mcp` is the protected resource. It stays off until the steps below are done and `MCP_OAUTH_ENABLED=true` is set. Personal access tokens keep working either way.

WorkOS reference: <https://workos.com/docs/authkit/mcp>.

## What Flump does once it is on

- `GET /.well-known/oauth-protected-resource` (and the same path ending `/mcp` or `/v1/mcp`) names the MCP URL, the AuthKit domain and the scopes. While OAuth is off these answer 404.
- A request to `/mcp` with no valid credential gets 401 with `WWW-Authenticate: Bearer realm="flump-mcp", resource_metadata="<MCP origin>/.well-known/oauth-protected-resource/mcp"`. That is how Claude and ChatGPT find where to send the person to sign in.
- An access token is accepted only when it is signed by AuthKit's keys (`<AuthKit domain>/oauth2/jwks`, RS256 or ES256), its issuer is the AuthKit domain, its audience is exactly `MCP_RESOURCE_URL`, it has not expired, and it carries a user (`sub`), an authorization id (`sid`) and a client id. Tokens for an AI agent identity (`sub_profile` "ai_agent") and tokens issued to Flump's own web app client are refused.
- The token's `sub` is the WorkOS user id, the same id a web sign-in resolves to, so the connection reads that person's data.
- Every new connection waits for the person's approval in Flump (security review, 21 December 2026). The first verified call from a new sign-in records the connection as waiting and answers HTTP 403 with a JSON-RPC error (code `-32001`, `data.code` `connection_not_approved`, message "Open Flump, go to Connect AI and approve this connection."). Nothing is read until the person approves it under Connect AI, Connected apps, on the web or the phone. Approving needs at least one data set shared under "What AI can use" (409 `ai_data_access_required` otherwise), is audited (`mcp_connection.approved`) and records the AI access consent.
- HTTP 401 is kept for a token that is invalid, expired or belongs to a disconnected connection, so the AI app asks the person to sign in again only when that helps.
- The person's AI data access settings decide what an approved connection reads, as for a token.
- The kill switch (`MCP_ENABLED`), the allow-list (`MCP_OPEN_ACCESS`, `MCP_ALLOWED_USER_IDS`, through the Connect AI rollout flag), the beta, the terms and Flump Plus apply exactly as for a token.
- Each sign-in is a connection the person can see, approve and disconnect under Connected apps (`GET /mcp-connections`, `POST /mcp-connections/:id/approve`, `PATCH /mcp-connections/:id`, `DELETE /mcp-connections/:id`). Disconnecting ends every sign-in of that app (every connection with the same client id), is never undone, and stays refused even while AuthKit still issues tokens for it. If the same app signs in again later, that is a new connection, which waits for approval again. Resetting financial data disconnects every app.
- The name shown for an app is the `client_name` from its Client ID Metadata Document only when its host is on `MCP_OAUTH_CLIENT_HOSTS` (the fetch follows no redirect, gives up after 3 seconds and reads at most 16 KiB); otherwise the host of its client id (for example `claude.ai`), or "Unnamed AI app" for a dynamically registered client.
- A person can have at most 10 connections that are not disconnected, and at most 3 from the same app; a further sign-in is refused (403 `too_many_connections`) until they disconnect one.
- Tokens accept 30 seconds of clock difference on their expiry and issue times.

## Scopes

Flump advertises only `offline_access`. Every approved connection reads the data sets the person shares (the `mcp:read:anonymized` scope inside Flump), and any other scope a token claims is ignored.

| What                     | Where it comes from                                                         | What it allows in Flump                                                                 |
| ------------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| an approved connection   | signing in, then the person approving it in Flump                           | read the data sets the person shares                                                    |
| `offline_access`         | standard scope                                                              | the AI app refreshes its 5 minute access token without asking again                     |
| proposing changes switch | "Let this app propose changes for you to review" on the approved connection | propose changes for the person to review and save in Flump (`write:stage` inside Flump) |

The switch is off for every new connection, can be turned on only once the connection is approved, is sent with `If-Match` and is audited (`mcp_connection.proposals_changed`). Nothing lets an AI app save, undo or delete anything itself. The earlier `flump:propose` custom scope is no longer used: if it was added in WorkOS it can be removed, and a token that still claims it gets nothing more.

## WorkOS dashboard steps (owner)

Do these in the production environment, and again in staging if staging should take sign-ins.

1. Find the AuthKit domain: the `https://<name>.authkit.app` address (or the custom auth domain) shown for AuthKit in the dashboard. This is `MCP_OAUTH_ISSUER`.
2. Connect, Configuration: turn on **Client ID Metadata Document (CIMD)**. Claude uses it; AuthKit makes one application per client metadata URL.
3. Connect, Configuration: turn on **Dynamic Client Registration (DCR)** for AI apps that do not use CIMD yet. Each registration makes its own application.
4. Connect, Configuration: add a **Resource Indicator** equal to the public MCP URL, exactly as `MCP_RESOURCE_URL` will be set (for example `https://api.flump.app/mcp`, no trailing slash). Set it as the default with "..." then "Set as default", so an app that does not send `resource` still gets a token Flump accepts.
5. Do not add a custom scope. Proposing changes is a switch on each connection in Flump, not a scope.
6. Redirect URIs: nothing to add. With CIMD and DCR each app brings its own redirect URI (Claude's is `https://claude.ai/api/mcp/auth_callback`; ChatGPT registers its own).
7. Leave the access token duration at its default of 5 minutes (default AuthKit application, Sessions tab). Flump checks each token's expiry; refresh tokens do the rest.

## Railway variables (backend service)

| Variable                 | Value                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| `MCP_OAUTH_ENABLED`      | `true` to turn it on; unset or `false` to turn it off                                               |
| `MCP_OAUTH_ISSUER`       | the AuthKit domain from step 1, https, no trailing slash                                            |
| `MCP_RESOURCE_URL`       | the public MCP URL from step 4, https, exactly the same                                             |
| `MCP_OAUTH_CLIENT_HOSTS` | optional: the hosts whose AI apps may connect, comma separated, for example `claude.ai,chatgpt.com` |

`MCP_OAUTH_CLIENT_HOSTS` defaults to unset: any AI app may sign in, and each new connection still waits for the person's approval in Flump. Once it is set, only apps whose Client ID Metadata Document is served from a listed host (matched exactly) may connect, and dynamically registered (DCR) clients are refused, because their client id does not say where they come from. Check the host each app uses before setting it (Claude's metadata document is on `claude.ai`); a refused app gets 403 `client_not_allowed`. Entries that are not bare host names are dropped, and a list with no valid entry counts as unset.

The backend reads these at boot, so redeploy after changing them. If `MCP_OAUTH_ENABLED=true` but either URL is missing or not https, OAuth stays off and the boot log says which variable to fix. `MCP_AUDIENCE` and `AUTH_SERVER_URL` are no longer read; they can be removed.

## Check it works

1. `curl https://<backend>/.well-known/oauth-protected-resource/mcp` returns the MCP URL and the AuthKit domain.
2. `curl -i -X POST https://<backend>/mcp` returns 401 with `resource_metadata=` in `WWW-Authenticate`.
3. In Claude, Settings, Connectors, add a custom connector with the MCP URL. Sign in with a test account that shares at least one data set in Connect AI. Ask Claude to list the accounts.
4. Claude's first call is refused with "Open Flump, go to Connect AI and approve this connection." In Flump, Settings, Connect AI, Connected apps lists `claude.ai` as waiting for approval. Approve it, then ask Claude again: it now lists the accounts.
5. Disconnect it under Connected apps: Claude's next call gets 401. Signing in again from Claude makes a new connection that waits for approval.

## Still to do

- Ending the AuthKit session when a person disconnects an app. The WorkOS Node SDK (12.4.2) has `userManagement.revokeSession({ sessionId })`, but Flump stores only a SHA-256 of the token's `sid`, and it is not yet confirmed that the `sid` in an MCP access token is a user management session id. Until both are settled, disconnecting refuses the connection in Flump (which is what protects the data) and AuthKit may keep issuing tokens that Flump refuses.

## Turning it off

Set `MCP_OAUTH_ENABLED=false` and redeploy: every sign-in connection is refused at once and the discovery routes answer 404. `MCP_ENABLED=false` turns off tokens and sign-in connections together, without a redeploy.
