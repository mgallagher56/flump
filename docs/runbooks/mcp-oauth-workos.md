# Runbook: sign-in connections for Claude and ChatGPT (MCP OAuth with WorkOS AuthKit)

Owner decision, 20 December 2026: people can connect Claude and ChatGPT to Flump by signing in, not only by pasting a token. WorkOS AuthKit is the authorization server; Flump's `/mcp` is the protected resource. It stays off until the steps below are done and `MCP_OAUTH_ENABLED=true` is set. Personal access tokens keep working either way.

WorkOS reference: <https://workos.com/docs/authkit/mcp>.

## What Flump does once it is on

- `GET /.well-known/oauth-protected-resource` (and the same path ending `/mcp` or `/v1/mcp`) names the MCP URL, the AuthKit domain and the scopes. While OAuth is off these answer 404.
- A request to `/mcp` with no valid credential gets 401 with `WWW-Authenticate: Bearer realm="flump-mcp", resource_metadata="<MCP origin>/.well-known/oauth-protected-resource/mcp"`. That is how Claude and ChatGPT find where to send the person to sign in.
- An access token is accepted only when it is signed by AuthKit's keys (`<AuthKit domain>/oauth2/jwks`, RS256 or ES256), its issuer is the AuthKit domain, its audience is exactly `MCP_RESOURCE_URL`, it has not expired, and it carries a user (`sub`), an authorization id (`sid`) and a client id. Tokens for an AI agent identity (`sub_profile` "ai_agent") and tokens issued to Flump's own web app client are refused.
- The token's `sub` is the WorkOS user id, the same id a web sign-in resolves to, so the connection reads that person's data.
- Every new connection waits for the person's approval in Flump (security review, 21 December 2026). The first verified call from a new sign-in records the connection as waiting. The handshake succeeds, with one tool (`approve_connection_in_flump`) and none of Flump's own; the server instructions and every tool call say "Open Flump, go to Connect AI (link) and approve this connection. Then start a new chat here.", with the link built from `WEB_ORIGIN`. A waiting app may only `POST`: a request for an event stream gets 405. Until 24 December 2026 every call was refused with HTTP 403, handshake included, and Claude showed "Server not responding" in place of the message. Nothing is read until the person approves it under Connect AI, Connected apps, on the web or the phone. Approving needs at least one data set shared under "What AI can use" (409 `ai_data_access_required` otherwise), is audited (`mcp_connection.approved`) and records the AI access consent.
- Every other refusal of a genuine token (Flump Plus needed, updated terms to read, too many connections, Connect AI closed) also gets a handshake, with the reason in the server instructions, in one tool (`why_flump_is_not_available`) and in the answer to every tool call. Nothing is read. `GET /mcp/input` still answers 403 with the code.
- HTTP 401 is kept for a token that is invalid, expired or belongs to a disconnected connection, so the AI app asks the person to sign in again only when that helps.
- The person's AI data access settings decide what an approved connection reads, as for a token.
- The kill switch (`MCP_ENABLED`), the Connect AI rollout flag, the terms and Flump Plus apply exactly as for a token.
- Each sign-in is a connection the person can see, approve and disconnect under Connected apps (`GET /mcp-connections`, `POST /mcp-connections/:id/approve`, `DELETE /mcp-connections/:id`). Disconnecting ends every sign-in of that app (every connection with the same client id), is never undone, and stays refused even while AuthKit still issues tokens for it. If the same app signs in again later, that is a new connection, which waits for approval again. Resetting financial data disconnects every app. The record of a disconnected app is deleted after 90 days; a call from that app after that is a new connection, which waits for approval.
- The name shown for an app is the `client_name` from its Client ID Metadata Document only when its host is on `MCP_OAUTH_CLIENT_HOSTS` (the fetch follows no redirect, gives up after 3 seconds and reads at most 16 KiB); otherwise the host of its client id (for example `claude.ai`), or "Unnamed AI app" for a dynamically registered client.
- A person can have at most 10 connections that are not disconnected, and at most 3 from the same app; a further sign-in is refused (`too_many_connections`) until they disconnect one. A connection never approved stops counting after a day: the next new connection deletes it. If its AI app calls again, it waits for approval again.
- Tokens accept 30 seconds of clock difference on their expiry and issue times.

## Scopes

Flump advertises only `offline_access`. Every approved connection reads the data sets the person shares (the `mcp:read:anonymized` scope inside Flump), and any other scope a token claims is ignored.

| What                   | Where it comes from                               | What it allows in Flump                                                                                                                   |
| ---------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| an approved connection | signing in, then the person approving it in Flump | read the data sets the person shares, and propose changes to them for the person to review and save in Flump (`write:stage` inside Flump) |
| `offline_access`       | standard scope                                    | the AI app refreshes its 5 minute access token without asking again                                                                       |

Approving covers both: a separate switch for proposals was taken out on 24 December 2026. With nothing shared, an approved app can neither read nor propose. Nothing lets an AI app save, undo or delete anything itself. The earlier `flump:propose` custom scope is no longer used: if it was added in WorkOS it can be removed, and a token that still claims it gets nothing more.

## WorkOS dashboard steps (owner)

Do these in the production environment, and again in staging if staging should take sign-ins.

1. Find the AuthKit domain: the `https://<name>.authkit.app` address (or the custom auth domain) shown for AuthKit in the dashboard. This is `MCP_OAUTH_ISSUER`.
2. Connect, Configuration: turn on **Client ID Metadata Document (CIMD)**. Claude uses it; AuthKit makes one application per client metadata URL.
3. Connect, Configuration: turn on **Dynamic Client Registration (DCR)** for AI apps that do not use CIMD yet. Each registration makes its own application.
4. Connect, Configuration: add a **Resource Indicator** equal to the public MCP URL, exactly as `MCP_RESOURCE_URL` will be set (for example `https://api.flump.app/mcp`, no trailing slash). Set it as the default with "..." then "Set as default", so an app that does not send `resource` still gets a token Flump accepts.
5. Do not add a custom scope. Proposing changes comes with the approval in Flump, not with a scope.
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
4. Claude shows Flump as connected, and its first answer is "Open Flump, go to Connect AI (link) and approve this connection. Then start a new chat here." In Flump, Settings, Connect AI, Connected apps lists `claude.ai` as waiting for approval. Approve it, then ask again in a new chat: Claude now lists the accounts.
5. Disconnect it under Connected apps: Claude's next call gets 401. Sign in again from Claude: it makes a new connection that waits for approval. The backend log shows `mcp_oauth_pending`, not `reason=revoked`.

Do steps 3 to 5 by hand with a real AI app before each release that changes connecting, approving or disconnecting. The tests use a stand-in for WorkOS, so they cannot show that a real app connects.

## Disconnecting an app

A token's `sid` is the id of the consent the person gave the app ([WorkOS token claims](https://workos.com/docs/authkit/connect/token-claims)), and WorkOS reuses that consent at every later sign-in. Until 24 December 2026 Flump took each sign-in for a new `sid`, so an app that had been disconnected could never be connected again by the same person: every new token belonged to the disconnected connection. On that day seven sign-ins from Claude carried one consent id, and the first after the consent was removed carried a new one.

So disconnecting an app, and resetting financial data, revoke the connection in Flump first (this is what protects the data) and then end the person's authorization of that app at WorkOS (`DELETE /user_management/users/{id}/authorized_applications/{client id}`), which also ends its refresh tokens. `mcp_oauth_connections.authorization_ended_at` records that WorkOS confirmed it. WorkOS gets one attempt of 4 seconds: the call names only the person and the app, so a late retry could end a newer sign-in. If it does not answer, or the app was disconnected before this existed, the refused call of the next sign-in ends it, so signing in a second time works. Only a token issued after the disconnect does this.

Log lines: `AI app authorization not ended` is a failure; `WorkOS knew no authorization to end` is a 404, which counts as ended; `mcp_oauth_authorization_reused` means a new sign-in still carried an authorization WorkOS had confirmed as ended, and Flump ended it again. If the last one repeats for a person, WorkOS is not ending the consent and the account has to be looked at by hand.

Confirmed on the live site on 25 December 2026: ending one authorization, not the whole app entry, gives the next sign-in a new consent id. Step 5 above checks it.

## Turning it off

Set `MCP_OAUTH_ENABLED=false` and redeploy: every sign-in connection is refused at once and the discovery routes answer 404. `MCP_ENABLED=false` turns off tokens and sign-in connections together, without a redeploy.
