# Flump threat model (condensed)

Source: section 2 of `docs/audit/plans/E20-plan-draft.md`. This is a living summary; the plan holds the evidence references.

## Assets

| Asset                                                                                             | Location                                                                                                                     | Notes                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `__Host-wos-session` sealed cookie in production, `wos-session` in dev (access and refresh token) | Browser cookie, sealed with `WORKOS_COOKIE_PASSWORD`                                                                         | HttpOnly, `SameSite=Lax`, `Secure` only when `WORKOS_REDIRECT_URI` is https                                                                                                                  |
| WorkOS access token (JWT)                                                                         | Web server memory, and the sealed session cookie                                                                             | Never readable by browser JavaScript (`apps/web/app/ratchets/no-browser-token.test.ts`)                                                                                                      |
| MCP personal access tokens                                                                        | SHA-256 hash in `mcp_tokens`; raw value shown once                                                                           | 128-bit random                                                                                                                                                                               |
| Bank provider tokens                                                                              | AES-256-GCM in `bank_connections`                                                                                            | No key id, so the key cannot yet be rotated                                                                                                                                                  |
| Secrets                                                                                           | Railway environment                                                                                                          | Rotation (D-12) still open                                                                                                                                                                   |
| Financial data and PII                                                                            | Postgres                                                                                                                     | Receipts are stored as base64 text and may contain addresses and EXIF GPS                                                                                                                    |
| Account names, goal labels, MCP token names, Group expenses names, descriptions and share links   | AES-256-GCM in `accounts`, `account_goals`, `mcp_tokens` and the `split_` tables once `NAME_ENCRYPTION_MODE` is set (E36 H4) | Own keyring; protects a leaked dump, backup or read-only role, not a compromised backend. Copies in `idempotency_keys` and `import_batches` stay plaintext (accepted, `crypto-inventory.md`) |
| Onboarding seed (salary)                                                                          | Non-HttpOnly cookie (host-only) and localStorage                                                                             |                                                                                                                                                                                              |
| Calculation integrity and agent context                                                           | Postgres, MCP outputs                                                                                                        | Prompt-injection target                                                                                                                                                                      |

## Actors

- A1 anonymous internet attacker
- A2 authenticated malicious tenant
- A3 XSS attacker (stored data or compromised dependency)
- A4 same-site attacker on any `sibling` host (and possibly other `*.up.railway.app` apps if that suffix is not on the Public Suffix List; to verify)
- A5 compromised or prompt-injected AI client holding a PAT
- A6 hostile third-party data source (for example bank merchant descriptions)
- A7 compromised dependency, CI action or container image
- A8 operator or insider with Railway access

## Trust boundaries

| ID   | Between                                                  | Credential                                                                                                    |
| ---- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| TB1  | browser and web SSR                                      | cookie                                                                                                        |
| TB2  | browser and backend directly                             | not used by the web app: its browser calls go to the same-origin `/api` proxy; CORS allow-list on the backend |
| TB3  | web server and backend                                   | bearer, server to server                                                                                      |
| TB4  | backend and Postgres                                     | TLS                                                                                                           |
| TB5  | backend and WorkOS API                                   | API key                                                                                                       |
| TB6  | backend and bank providers                               | user tokens, fixed hosts                                                                                      |
| TB7  | AI client and `/mcp`                                     | PAT                                                                                                           |
| TB8  | tool output and LLM context                              | stored third-party text                                                                                       |
| TB9  | CI and GitHub/Railway secrets                            |                                                                                                               |
| TB10 | marketing and web                                        | shared parent-domain cookies                                                                                  |
| TB11 | backend and Frankfurter (exchange rates)                 | none; fixed host, no redirects, the answer checked and cut to the listed currencies                           |
| TB12 | backend and Cloudflare Turnstile (own sign-in page, off) | secret key; fixed host, the answer checked for action and host                                                |

## Principal risks and mitigation tasks

| Component              | Main risk                                                                                        | Task                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Web SSR and session    | CSRF from same-site origins, `GET /logout`                                                       | Q1, Q2, Q7, Q15, Phase 1 and 2                |
| Backend REST           | Bearer replay until `exp`, mass assignment, error text echoed                                    | Q4 to Q6, Phases 3 and 4                      |
| Authorisation          | Cross-user reads and writes unproven by integration tests                                        | Phase 6                                       |
| MCP                    | PAT theft, unlimited pre-auth guessing, leaked error text, unenforced scopes                     | Q10 (this PR), Q11, Phase 7                   |
| Receipts and avatar    | Polyglot or oversize upload, `href={dataURL}` sink                                               | Q9, Phase 5                                   |
| Auth (WorkOS)          | Issuer not pinned, no audience or client binding                                                 | Q5, Q12                                       |
| Own sign-in page (off) | Code guessing, inbox flooding, lock-outs, telling who has an account                             | Built in: `docs/security/own-sign-in.md`      |
| Bank connections       | Forgeable OAuth `state` (flow currently dead), raw provider errors                               | L2, E16                                       |
| Marketing              | `e.stack` in 500 bodies, `script-src https:` negating the nonce, per-request env mutation        | Q8 (this PR)                                  |
| Supply chain           | Compromised action or dependency, secret in git history                                          | E18, T2 to T4                                 |
| Mobile auth (WorkOS)   | Old refresh tokens not retired: a replay 65 s after rotation was accepted (staging, 26 Nov 2026) | Open, blocks public launch (E12 S2b, PR #951) |

## Known weak points in the request check

All found on 22 Dec 2026 while fixing the receipt file parser (`receiptBody`), and all older than it. The check is `apps/backend/src/contract/contract-shadow.interceptor.ts`.

- **A 1 MB account map takes about a quarter of a second to refuse.** The import preview and commit routes take a map of any size, and zod checks every entry. `REFUSED_BODY_LIMIT` bounds it: after 30 refused requests in a minute a person gets a 429 from every route that takes a body, before any check. The usual limits for each person do not count refused requests, because the check runs before `UserRateLimitInterceptor`.
- **A refused request to a route with no body is not counted for each person.** Only the limit of 300 requests a minute for each address applies. Checking an id or a query is cheap, and a receipt file is read before the person is known, so a limit for each person would not save that work.
- **A check that throws lets the request through.** This is a written choice, so that a fault in the check cannot break the app. No request within the size limits was found that makes it throw. Refusing instead needs a review of what it would break first.

## Worst current chain (AC1)

XSS, then calls to the same-origin `/api` proxy as the signed-in person for as long as the page is open. The script cannot read the access token: no loader returns it, and the session cookie is HttpOnly. The proxy forwards only its allow-list of routes, and the enforced CSP (a nonce in `script-src`) limits XSS.
