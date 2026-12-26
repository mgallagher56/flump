/**
 * Route matrix for the authorisation proof (E20-N22). Every route the AppModule registers has a
 * row here; route-coverage.spec.ts fails on a route with no row and on a row with no route.
 *
 * - "covered": exercised by the named spec, which records each route it ran and compares that
 *   set with the matrix, so a row cannot claim coverage the spec does not give.
 * - "public": no AuthGuard by design (UNGUARDED_ALLOWLIST below is enforced separately).
 *
 * Keys are "METHOD /path" with Nest's `:param` syntax.
 */
export type MatrixRow =
  | {
      status: "covered";
      spec:
        | "finance"
        | "budget"
        | "tax"
        | "invoicing"
        | "user-profile"
        | "mcp-tokens"
        | "mcp-connections"
        | "snapshots"
        | "imports"
        | "beta"
        | "household"
        | "workspace"
        | "feedback"
        | "features"
        | "billing"
        | "ask"
        | "check-in-reminders"
        | "receipt-reading"
        | "exchange-rates"
        | "split-costs"
        | "business"
        | "plans"
        | "news-emails"
        | "adverts"
        | "plus-sharing"
        | "view-access";
    }
  | {
      status: "public";
      reason: string;
      spec?: "mcp" | "billing" | "check-in-reminders" | "mcp-connections" | "news-emails";
    };

const finance = { status: "covered", spec: "finance" } as const;
const budget = { status: "covered", spec: "budget" } as const;
const tax = { status: "covered", spec: "tax" } as const;
const invoicing = { status: "covered", spec: "invoicing" } as const;
const userProfile = { status: "covered", spec: "user-profile" } as const;
const mcpTokens = { status: "covered", spec: "mcp-tokens" } as const;
const mcpConnections = { status: "covered", spec: "mcp-connections" } as const;
const oauthDiscovery = {
  status: "public",
  reason:
    "RFC 9728 protected resource metadata for /mcp: the MCP URL, the AuthKit domain and the scopes, no user data; 404 while OAuth is off",
  spec: "mcp-connections",
} as const;
const snapshots = { status: "covered", spec: "snapshots" } as const;
const imports = { status: "covered", spec: "imports" } as const;
const beta = { status: "covered", spec: "beta" } as const;
const household = { status: "covered", spec: "household" } as const;
const workspace = { status: "covered", spec: "workspace" } as const;
const feedback = { status: "covered", spec: "feedback" } as const;
const features = { status: "covered", spec: "features" } as const;
const billing = { status: "covered", spec: "billing" } as const;
const receiptReading = { status: "covered", spec: "receipt-reading" } as const;
const ask = { status: "covered", spec: "ask" } as const;
const checkInReminders = { status: "covered", spec: "check-in-reminders" } as const;
const exchangeRates = { status: "covered", spec: "exchange-rates" } as const;
const newsEmails = { status: "covered", spec: "news-emails" } as const;
const adverts = { status: "covered", spec: "adverts" } as const;
const plusSharing = { status: "covered", spec: "plus-sharing" } as const;
const viewAccess = { status: "covered", spec: "view-access" } as const;
const splitCosts = { status: "covered", spec: "split-costs" } as const;
const business = { status: "covered", spec: "business" } as const;
const plans = { status: "covered", spec: "plans" } as const;
const mcpTransport = {
  status: "public",
  reason: "MCP transport, authenticates with a PAT itself (authz.mcp.spec.ts)",
  spec: "mcp",
} as const;

export const ROUTE_MATRIX: Readonly<Record<string, MatrixRow>> = {
  // Public by design.
  "GET /": { status: "public", reason: "app hello route" },
  "GET /health": { status: "public", reason: "liveness probe" },
  "GET /health/ready": { status: "public", reason: "readiness probe" },
  "GET /app/client-policy": {
    status: "public",
    reason: "mobile client version policy (no user data)",
  },
  "GET /mcp": mcpTransport,
  "POST /mcp": mcpTransport,
  "GET /mcp/input": mcpTransport,
  "GET /.well-known/oauth-protected-resource": oauthDiscovery,
  "GET /.well-known/oauth-protected-resource/mcp": oauthDiscovery,
  "GET /.well-known/oauth-protected-resource/v1/mcp": oauthDiscovery,

  // Finance controller.
  "GET /accounts": finance,
  "GET /account-details": finance,
  "GET /accounts/:id": finance,
  "GET /accounts/:id/details": finance,
  "POST /accounts": finance,
  "POST /accounts/mortgage-with-property": finance,
  "POST /accounts/home-pair": finance,
  "POST /accounts/home-pair/delete": finance,
  "PATCH /accounts/:id": finance,
  "DELETE /accounts/:id": finance,
  "GET /account-goals": finance,
  "GET /accounts/:id/goals": finance,
  "POST /accounts/:id/goals": finance,
  "PATCH /account-goals/:id": finance,
  "DELETE /account-goals/:id": finance,
  "GET /bank-connections": finance,
  "GET /bank-connections/capability": finance,
  "POST /bank-connections": finance,
  "POST /bank-connections/:id/refresh": finance,
  "DELETE /bank-connections/:id": finance,

  // Budget controller.
  "GET /budget-entries": budget,
  "POST /budget-entries/categories": budget,
  "POST /budget-entries": budget,
  "PATCH /budget-entries/:id": budget,
  "DELETE /budget-entries/:id": budget,

  // Tax controller (E20-N23).
  "GET /tax-records": tax,
  "GET /tax-records/:id": tax,
  "GET /tax-records/:id/receipt": tax,
  "PUT /tax-records/:id/receipt": tax,
  "POST /tax-records/bulk": tax,
  "POST /tax-records/bulk-delete": tax,
  "POST /tax-records": tax,
  "PATCH /tax-records/:id": tax,
  "DELETE /tax-records/:id": tax,

  // Self-employed work tracking and invoicing controller (E37 S1).
  "GET /invoicing/settings": invoicing,
  "PATCH /invoicing/settings": invoicing,
  "GET /work-logs": invoicing,
  "POST /work-logs": invoicing,
  "PATCH /work-logs/:id": invoicing,
  "DELETE /work-logs/:id": invoicing,
  "GET /work-timer": invoicing,
  "POST /work-timer": invoicing,
  "POST /work-timer/stop": invoicing,
  "DELETE /work-timer/:id": invoicing,
  "GET /invoices": invoicing,
  "GET /invoices/:id": invoicing,
  "POST /invoices": invoicing,
  "PATCH /invoices/:id": invoicing,
  "DELETE /invoices/:id": invoicing,
  "POST /invoices/:id/issue": invoicing,
  "POST /invoices/:id/mark-paid": invoicing,
  "POST /invoices/:id/mark-unpaid": invoicing,
  "POST /invoices/:id/change-paid-date": invoicing,
  "POST /invoices/:id/void": invoicing,
  "POST /invoices/:id/restore-draft": invoicing,
  "POST /invoices/:id/sync-to-tax": invoicing,

  // User-profile controller (E20-N23).
  "GET /user-profile": userProfile,
  "GET /user-profile/email": userProfile,
  "PATCH /user-profile": userProfile,
  "POST /user-profile/send-password-reset": userProfile,
  "POST /user-profile/email-change": userProfile,
  "POST /user-profile/email-change/confirm": userProfile,
  // Lives in authz.user-profile.spec.ts: like the password reset it acts only on the caller.
  "POST /session/sign-out": userProfile,
  "POST /session/sign-out-everywhere": userProfile,
  "POST /user-profile/reset-financial-data": userProfile,
  "GET /user-profile/pay-hours": userProfile,
  "POST /user-profile/pay-hours": userProfile,
  "DELETE /user-profile/pay-hours/:id": userProfile,
  "GET /user-profile/pay-history": userProfile,
  "POST /user-profile/pay-history": userProfile,
  "PATCH /user-profile/pay-history/:id": userProfile,
  "DELETE /user-profile/pay-history/:id": userProfile,
  "PATCH /user-profile/checklist": userProfile,
  "DELETE /user-profile": userProfile,
  "GET /user-profile/export": userProfile,
  "GET /user-profile/export/csv": userProfile,
  "GET /user-profile/export/summary": userProfile,
  "GET /user-profile/terms-acceptance": userProfile,
  "POST /user-profile/terms-acceptance": userProfile,
  "GET /user-profile/legal-documents/:document": userProfile,

  // Retirement plan controller (E33).
  "GET /retirement-plan": userProfile,
  "PUT /retirement-plan": userProfile,

  // Monthly snapshots (E30).
  "GET /snapshots/check-ins": snapshots,
  "PUT /snapshots/:month": snapshots,

  // Import pipeline (E17 re-plan PR C).
  "POST /imports": imports,
  "GET /imports": imports,
  "GET /imports/:id": imports,
  "POST /imports/:id/preview": imports,
  "POST /imports/:id/commit": imports,
  "POST /imports/:id/revert": imports,
  "POST /imports/:id/discard": imports,

  // MCP token management (E20-N23). The /mcp transport itself is public, see above.
  "GET /mcp-tokens": mcpTokens,
  "POST /mcp-tokens": mcpTokens,
  "DELETE /mcp-tokens/:id": mcpTokens,
  "GET /mcp-tokens/context-pack": mcpTokens,
  "GET /mcp-tokens/:id/activity": mcpTokens,
  "GET /ai-data-access": mcpTokens,
  "PUT /ai-data-access": mcpTokens,
  // AI apps connected through Flump sign-in (OAuth): web and phone sessions only.
  "GET /mcp-connections": mcpConnections,
  "DELETE /mcp-connections/:id": mcpConnections,
  "POST /mcp-connections/:id/approve": mcpConnections,
  "POST /mcp-connections/sign-in": mcpConnections,

  // Admin routes: BETA_ADMIN_USER_IDS only, the 404 of an unknown route for anyone else.
  "GET /beta/admin": beta,
  "GET /beta/admin/plus": beta,
  "POST /beta/admin/plus": beta,
  // Legal change emails: admin only (BetaAdminGuard), the 404 of an unknown route otherwise.
  "POST /beta/admin/legal-notices": beta,
  // Send feedback: any signed-in member sends; the inbox is admin only (BetaAdminGuard).
  "POST /feedback": feedback,
  "GET /beta/admin/feedback": feedback,
  "PATCH /beta/admin/feedback/:id": feedback,
  "DELETE /beta/admin/feedback/:id": feedback,
  // Rollout flags: each caller reads only the areas on for them.
  // In-app AI questions: signed-in sessions only (an AI connection token gets 401).
  "POST /ask": ask,
  "GET /ask/status": ask,
  "PUT /me/ask-consent": ask,
  // Reading a receipt with AI: signed-in sessions only, as for AI questions.
  "POST /tax-records/read-receipt": receiptReading,
  "GET /receipt-reading/status": receiptReading,
  "PUT /me/receipt-reading-consent": receiptReading,
  // Check-in reminder emails: the caller's own consent only.
  "GET /check-in-reminders": checkInReminders,
  "PUT /check-in-reminders": checkInReminders,
  "POST /check-in-reminders/unsubscribe": {
    status: "public",
    reason:
      "the reminder email's unsubscribe link: the token is the only credential and can only turn reminders off; always 204 (E30 PR3)",
    spec: "check-in-reminders",
  },
  "GET /advert": adverts,
  "PUT /advert": adverts,
  "DELETE /advert": adverts,
  "GET /beta/admin/adverts": adverts,
  // News and offers by email: the caller's own choice only.
  "GET /news-emails": newsEmails,
  "PUT /news-emails": newsEmails,
  "POST /news-emails/site-requests": {
    status: "public",
    reason:
      "the website's news form: strictly limited, stores nothing about the address and answers the same words whether or not it is on the list",
    spec: "news-emails",
  },
  "POST /news-emails/confirm": {
    status: "public",
    reason:
      "the confirm email's link: the sealed token is the only credential and can only add its own address, once",
    spec: "news-emails",
  },
  "POST /webhooks/resend": {
    status: "public",
    reason: "Resend webhook authenticated via its HMAC signature over the raw body",
    spec: "news-emails",
  },
  "GET /sign-in": {
    status: "public",
    reason: "whether the emailed-code sign-in is on, read before anyone is signed in: no user data",
  },
  "POST /sign-in/code": {
    status: "public",
    reason:
      "asks for a sign-in code: a human check, limits per address and place, and one answer whether or not there is an account",
  },
  "POST /sign-in/session": {
    status: "public",
    reason:
      "a code with the sealed ticket it was sent for: the way in itself, five tries a ticket, checked by WorkOS",
  },
  "GET /features": features,
  // The owner's rollout page: admin only (BetaAdminGuard), the 404 of an unknown route otherwise.
  "GET /features/admin": features,
  "PUT /features/admin/:key/state": features,
  "POST /features/admin/:key/reviews": features,
  "DELETE /features/admin/:key/reviews/:id": features,
  "GET /features/public": {
    status: "public",
    reason: "the area keys on for everyone, for the marketing site: no user data, no user ids",
  },

  // Public rates, for anyone signed in with Group expenses open.
  "GET /exchange-rates/:date": exchangeRates,

  // Split costs: signed-in people only; a group answers only the people in it.
  "GET /split-groups": splitCosts,
  "POST /split-groups": splitCosts,
  "GET /split-groups/:id": splitCosts,
  "PATCH /split-groups/:id": splitCosts,
  "POST /split-groups/:id/leave": splitCosts,
  "GET /split-groups/:id/activity": splitCosts,
  "GET /split-groups/:id/link": splitCosts,
  "POST /split-groups/:id/link": splitCosts,
  "DELETE /split-groups/:id/link": splitCosts,
  "DELETE /split-groups/:id/people/:personId/access": splitCosts,
  "POST /split-links/join": splitCosts,
  "POST /split-links/open": {
    status: "public",
    reason:
      "a Split costs group for whoever holds its share link (256 random bits, sent in the body): names, costs and payments to look at, nothing to change; 404 for any link that does not work and while the area is off; authz.split-costs.spec.ts holds what it shows",
  },
  "POST /split-groups/:id/people": splitCosts,
  "PATCH /split-groups/:id/people/:personId": splitCosts,
  "DELETE /split-groups/:id/people/:personId": splitCosts,
  "POST /split-groups/:id/costs": splitCosts,
  "PATCH /split-groups/:id/costs/:costId": splitCosts,
  "DELETE /split-groups/:id/costs/:costId": splitCosts,
  "POST /split-groups/:id/costs/:costId/restore": splitCosts,
  "POST /split-groups/:id/payments": splitCosts,
  "DELETE /split-groups/:id/payments/:paymentId": splitCosts,
  "GET /business": business,
  "PUT /business": business,
  "PUT /business/balance": business,
  "POST /business/dates": business,
  "PATCH /business/dates/:id": business,
  "DELETE /business/dates/:id": business,
  "POST /business/money-in": business,
  "PATCH /business/money-in/:id": business,
  "DELETE /business/money-in/:id": business,
  "POST /business/costs": business,
  "PATCH /business/costs/:id": business,
  "DELETE /business/costs/:id": business,
  "POST /business/payments": business,
  "POST /business/payments/repaid": business,
  "PATCH /business/payments/:id": business,
  "DELETE /business/payments/:id": business,
  "GET /business/payments/:id/receipt": business,
  "GET /business/year-pack": business,
  "POST /business/people": business,
  "PATCH /business/people/:id": business,
  "DELETE /business/people/:id": business,
  "POST /business/people/:id/invitation": business,
  "DELETE /business/people/:id/invitation": business,
  "POST /business/people/:id/hand-over": business,
  "POST /business/invitations/preview": business,
  "POST /business/invitations/accept": business,
  "POST /business/leave": business,
  "POST /business/close": business,
  "PUT /business/payments/:id/receipt": business,
  "DELETE /business/payments/:id/receipt": business,
  "GET /plans": plans,
  "POST /plans": plans,
  "PUT /plans/:id": plans,
  "DELETE /plans/:id": plans,

  // Households (E34 C3), behind the household switch: an unknown route while it is off. Every
  // route is the caller's own; none reads or changes the other person's settings (G6).
  "GET /household": household,
  "POST /household/invitations": household,
  "DELETE /household/invitations": household,
  "POST /household/invitations/preview": household,
  "POST /household/invitations/accept": household,
  "POST /household/leave": household,
  // E34 C4: the caller's own account only (another person's id is the missing-id 404), and the
  // household view of shared accounts.
  "POST /household/shared-accounts": household,
  "POST /household/shared-accounts/past-balances": household,
  "GET /household/view": household,
  // E34 C6: the caller's own retirement sharing choice, the household's target (members only) and
  // the estimates of members who share.
  "POST /household/retirement-sharing": household,
  "POST /household/retirement-target": household,
  "GET /household/retirement": household,
  // E34 C6: the caller's own income comparison switch, and which of the two incomes is higher
  // (one of three words) when both members have switched it on.
  "POST /household/income-comparison-sharing": household,
  "GET /household/child-benefit-charge": household,
  // E34 C5: the caller's own budget line only, never income (another person's id is the missing-id
  // 404), and the shared lines with the shared breathing room.
  "POST /household/shared-budget-lines": household,
  "GET /household/budget": household,
  // E34 C5: the other member's shared joint accounts, and the caller's own matches to them.
  "GET /household/check-in": household,
  "POST /household/account-matches": household,

  // The picture's rows in one read (profile, accounts, budget, tax): the caller's own only.
  "GET /workspace": workspace,

  // Flump Plus billing and Stripe webhook.
  "GET /me/entitlements": billing,
  "POST /billing/checkout": billing,
  "POST /billing/portal": billing,
  "POST /billing/change-to-two": billing,
  "GET /plus-sharing": plusSharing,
  "POST /plus-sharing/invitations": plusSharing,
  "DELETE /plus-sharing/invitations": plusSharing,
  "POST /plus-sharing/invitations/preview": plusSharing,
  "POST /plus-sharing/invitations/accept": plusSharing,
  "POST /plus-sharing/remove": plusSharing,
  "POST /plus-sharing/leave": plusSharing,
  "GET /view-access": viewAccess,
  "POST /view-access": viewAccess,
  "POST /view-access/preview": viewAccess,
  "PATCH /view-access/:id": viewAccess,
  "POST /view-access/:id/stop": viewAccess,
  "GET /viewed-access": viewAccess,
  "POST /viewed-access/open": viewAccess,
  "GET /viewed-access/:id": viewAccess,
  "POST /viewed-access/:id/leave": viewAccess,
  "POST /webhooks/stripe": {
    status: "public",
    reason: "Stripe webhook authenticated via Stripe-Signature HMAC verification",
    spec: "billing",
  },
  "POST /webhooks/revenuecat": {
    status: "public",
    reason: "RevenueCat webhook authenticated by the shared Authorization header secret",
    spec: "billing",
  },
};

/** Routes allowed to carry no AuthGuard. Anything else without one fails the meta-test. */
export const UNGUARDED_ALLOWLIST: ReadonlyArray<string> = [
  "GET /",
  "GET /health",
  "GET /health/ready",
  "GET /mcp",
  "POST /mcp",
  // PAT only, through McpPatGuard (the /mcp transport's own authentication).
  "GET /mcp/input",
  // OAuth discovery for AI apps (RFC 9728): public by definition, no user data.
  "GET /.well-known/oauth-protected-resource",
  "GET /.well-known/oauth-protected-resource/mcp",
  "GET /.well-known/oauth-protected-resource/v1/mcp",
  "GET /app/client-policy",
  "GET /features/public",
  "POST /webhooks/stripe",
  "POST /webhooks/revenuecat",
  "POST /webhooks/resend",
  "POST /news-emails/site-requests",
  "POST /news-emails/confirm",
  "POST /check-in-reminders/unsubscribe",
  // Flump's own sign-in: nobody is signed in yet. modules/sign-in lists what protects each.
  "GET /sign-in",
  "POST /sign-in/code",
  "POST /sign-in/session",
  // Looking at a Split costs group by its share link: the link's secret is the way in, and it only reads.
  "POST /split-links/open",
];
