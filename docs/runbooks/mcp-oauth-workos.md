# Runbook: sign-in connections for Claude and ChatGPT (MCP OAuth with WorkOS AuthKit)

Owner decision, 20 December 2026: people can connect Claude and ChatGPT to Flump by signing in, not only by pasting a token. WorkOS AuthKit is the authorization server; Flump's `/mcp` is the protected resource. It stays off until the steps below are done and `MCP_OAUTH_ENABLED=true` is set. Personal access tokens keep working either way.

WorkOS reference: <https://workos.com/docs/authkit/mcp>.

## What Flump does once it is on

- `GET /.well-known/oauth-protected-resource` (and the same path ending `/mcp` or `/v1/mcp`) names the MCP URL, the AuthKit domain and the scopes. While OAuth is off these answer 404.
- A request to `/mcp` with no valid credential gets 401 with `WWW-Authenticate: Bearer realm="flump-mcp", resource_metadata="<MCP origin>/.well-known/oauth-protected-resource/mcp"`. That is how Claude and ChatGPT find where to send the person to sign in.
- An access token is accepted only when it is signed by AuthKit's keys (`<AuthKit domain>/oauth2/jwks`, RS256 or ES256), its issuer is the AuthKit domain, its audience is exactly `MCP_RESOURCE_URL`, it has not expired, and it carries a user (`sub`), an authorization id (`sid`) and a client id. Tokens for an AI agent identity (`sub_profile` "ai_agent") and tokens issued to Flump's own web app client are refused.
- The token's `sub` is the WorkOS user id, the same id a web sign-in resolves to, so the connection reads that person's data.
- The person's AI data access settings decide what the connection reads, as for a token. A first connection is refused (403 `ai_data_access_required`) while nothing is shared.
- The kill switch (`MCP_ENABLED`), the allow-list (`MCP_OPEN_ACCESS`, `MCP_ALLOWED_USER_IDS`, through the Connect AI rollout flag), the beta, the terms and Flump Plus apply exactly as for a token.
- Each sign-in is a connection the person can see and disconnect (`GET` and `DELETE /mcp-connections`; the web and phone screens come in a later change). A disconnected connection stays refused even while AuthKit still issues tokens for it. To connect again the person removes and re-adds the connector in their AI app.

## Scopes

| Scope            | Where it comes from                         | What it allows in Flump                                                                 |
| ---------------- | ------------------------------------------- | --------------------------------------------------------------------------------------- |
| any token        | signing in                                  | read the data sets the person shares (the `mcp:read:anonymized` scope inside Flump)     |
| `offline_access` | standard                                    | the AI app refreshes its 5 minute access token without asking again                     |
| `flump:propose`  | MCP custom scope, added in the WorkOS steps | propose changes for the person to review and save in Flump (`write:stage` inside Flump) |

No scope lets an AI app save, undo or delete anything itself.

## WorkOS dashboard steps (owner)

Do these in the production environment, and again in staging if staging should take sign-ins.

1. Find the AuthKit domain: the `https://<name>.authkit.app` address (or the custom auth domain) shown for AuthKit in the dashboard. This is `MCP_OAUTH_ISSUER`.
2. Connect, Configuration: turn on **Client ID Metadata Document (CIMD)**. Claude uses it; AuthKit makes one application per client metadata URL.
3. Connect, Configuration: turn on **Dynamic Client Registration (DCR)** for AI apps that do not use CIMD yet. Each registration makes its own application.
4. Connect, Configuration: add a **Resource Indicator** equal to the public MCP URL, exactly as `MCP_RESOURCE_URL` will be set (for example `https://api.flump.app/mcp`, no trailing slash). Set it as the default with "..." then "Set as default", so an app that does not send `resource` still gets a token Flump accepts.
5. Connect, Configuration, MCP: add the custom scope **`flump:propose`** with a description such as "Propose changes to your Flump records for you to review". Leave it out only if no AI app should be able to propose changes.
6. Redirect URIs: nothing to add. With CIMD and DCR each app brings its own redirect URI (Claude's is `https://claude.ai/api/mcp/auth_callback`; ChatGPT registers its own).
7. Leave the access token duration at its default of 5 minutes (default AuthKit application, Sessions tab). Flump checks each token's expiry; refresh tokens do the rest.

## Railway variables (backend service)

| Variable            | Value                                                    |
| ------------------- | -------------------------------------------------------- |
| `MCP_OAUTH_ENABLED` | `true` to turn it on; unset or `false` to turn it off    |
| `MCP_OAUTH_ISSUER`  | the AuthKit domain from step 1, https, no trailing slash |
| `MCP_RESOURCE_URL`  | the public MCP URL from step 4, https, exactly the same  |

The backend reads these at boot, so redeploy after changing them. If `MCP_OAUTH_ENABLED=true` but either URL is missing or not https, OAuth stays off and the boot log says which variable to fix. `MCP_AUDIENCE` and `AUTH_SERVER_URL` are no longer read; they can be removed.

## Check it works

1. `curl https://<backend>/.well-known/oauth-protected-resource/mcp` returns the MCP URL and the AuthKit domain.
2. `curl -i -X POST https://<backend>/mcp` returns 401 with `resource_metadata=` in `WWW-Authenticate`.
3. In Claude, Settings, Connectors, add a custom connector with the MCP URL. Sign in with a test account that shares at least one data set in Connect AI. Ask Claude to list the accounts.
4. `GET /mcp-connections` as that person lists one connection with `clientName` `claude.ai`. `DELETE /mcp-connections/<id>` disconnects it, and Claude's next call is refused.

## Turning it off

Set `MCP_OAUTH_ENABLED=false` and redeploy: every sign-in connection is refused at once and the discovery routes answer 404. `MCP_ENABLED=false` turns off tokens and sign-in connections together, without a redeploy.
