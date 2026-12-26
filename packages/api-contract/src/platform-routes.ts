import { z } from "zod";
import { AccountExportSummaryResponse, DeleteUserRequest } from "./domains/account-data.js";
import { AiDataAccessResponse, UpdateAiDataAccessRequest } from "./domains/ai-data-access.js";
import { BetaAdminDeleteResponse, BetaAdminStatusResponse } from "./domains/beta.js";
import {
  ChangeToTwoRequest,
  CreateCheckoutRequest,
  CreatePortalRequest,
  REVENUECAT_WEBHOOK_MAX_BYTES,
  SetAdminPlusRequest,
  STRIPE_WEBHOOK_MAX_BYTES,
} from "./domains/billing.js";
import {
  AddFeatureReviewRequest,
  AdminFeatureDto,
  AdminFeatureListResponse,
  DeleteFeatureReviewResponse,
  FeatureAdminParams,
  FeatureListResponse,
  FeatureReviewDto,
  FeatureReviewParams,
  PublicFeatureListResponse,
  SetFeatureStateRequest,
} from "./domains/features.js";
import {
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  FeedbackListQuery,
  FeedbackReportDto,
  FeedbackReportListResponse,
  UpdateFeedbackReportRequest,
} from "./domains/feedback.js";
import { SendLegalNoticesRequest, SendLegalNoticesResponse } from "./domains/legal-notices.js";
import {
  ConfirmNewsEmailsRequest,
  NewsEmailsResponse,
  RequestNewsEmailsRequest,
  RESEND_WEBHOOK_MAX_BYTES,
  ResendWebhookResponse,
  UpdateNewsEmailsRequest,
} from "./domains/news-emails.js";
import {
  CheckSignInCodeRequest,
  CheckSignInCodeResponse,
  SendSignInCodeRequest,
  SendSignInCodeResponse,
  SignInModeResponse,
} from "./domains/sign-in.js";
import { Uuid } from "./primitives.js";
import {
  AdminPlusResponse,
  BillingSessionUrlResponse,
  ClientPolicyResponse,
  DeleteUserResponse,
  EntitlementsResponse,
  HealthResponse,
  ReadinessResponse,
  RevenueCatWebhookResponse,
  StripeWebhookResponse,
} from "./responses.js";
import type { BaseRoute } from "./route-definition.js";

export const PLATFORM_GROUPS = [
  "app",
  "beta",
  "billing",
  "feedback",
  "mcp-tokens",
  "profile",
] as const;
type PlatformGroup = (typeof PLATFORM_GROUPS)[number];

const define = <const R extends BaseRoute<PlatformGroup>>(route: R): R => route;

const IdParams = z.strictObject({ id: Uuid });

/**
 * The routes the shared server answers for every product (`PlatformModule` in apps/backend): a
 * product adds them to its own list, so their requests and answers are checked too.
 */
export const platformRoutes = {
  /** Deleting an account and downloading what it holds. */
  accountData: {
    deleteUser: define({
      id: "profile.deleteUser",
      method: "DELETE",
      path: "user-profile",
      auth: "user",
      ownership: "user",
      body: DeleteUserRequest,
      group: "profile",
      response: DeleteUserResponse,
    }),
    export: define({
      id: "profile.export",
      method: "GET",
      path: "user-profile/export",
      auth: "user",
      ownership: "user",
      group: "profile",
    }),
    exportSummary: define({
      id: "profile.exportSummary",
      method: "GET",
      path: "user-profile/export/summary",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: AccountExportSummaryResponse,
    }),
    exportCsv: define({
      id: "profile.exportCsv",
      method: "GET",
      path: "user-profile/export/csv",
      auth: "user",
      ownership: "user",
      group: "profile",
    }),
  },
  /**
   * News and offers by email (22 Dec 2026): the mailing list, behind the `mailingList` flag. The
   * routes carry no `feature` tag because leaving works whatever the flag says; the service refuses
   * joining while it is off.
   */
  newsEmails: {
    /** Whether the caller can join, and whether they have. */
    get: define({
      id: "newsEmails.get",
      method: "GET",
      path: "news-emails",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: NewsEmailsResponse,
    }),
    /**
     * Join (with the wording's version) or leave. 409 `news_unavailable` when joining while the
     * list is closed; 409 `consent_outdated` for another wording version; 409 `email_unverified`
     * until the person has verified their sign-in address. Leaving always works.
     */
    update: define({
      id: "newsEmails.update",
      method: "PUT",
      path: "news-emails",
      auth: "user",
      ownership: "user",
      body: UpdateNewsEmailsRequest,
      group: "profile",
      response: NewsEmailsResponse,
    }),
    /**
     * The website's form: sends a confirm email, at most one per address a day, and adds nobody.
     * 204 whatever the address and whether or not an email went. 409 as above; 429 past the limit
     * for one internet address; 503 when the email could not be sent.
     */
    requestFromSite: define({
      id: "newsEmails.requestFromSite",
      method: "POST",
      path: "news-emails/site-requests",
      auth: "public",
      ownership: "none",
      status: 204,
      body: RequestNewsEmailsRequest,
      group: "profile",
    }),
    /** The confirm link's button: adds the address. 400 `link_invalid` when it is spent or old. */
    confirm: define({
      id: "newsEmails.confirm",
      method: "POST",
      path: "news-emails/confirm",
      auth: "public",
      ownership: "none",
      status: 204,
      body: ConfirmNewsEmailsRequest,
      group: "profile",
    }),
    /** Resend's webhook: signed, read as raw bytes and parsed only after the signature check. */
    resendWebhook: define({
      id: "newsEmails.resendWebhook",
      method: "POST",
      path: "webhooks/resend",
      auth: "public",
      ownership: "none",
      status: 200,
      group: "profile",
      rawBody: { contentTypes: ["application/json"], maxBytes: RESEND_WEBHOOK_MAX_BYTES },
      response: ResendWebhookResponse,
    }),
  },
  /**
   * AI data access (owner, 20 Dec 2026): which data sets AI may read and whether personal details
   * are shown. Signed-in sessions only (the AuthGuard takes WorkOS sessions alone, so an AI
   * connection token is refused with 401): an AI can never widen its own access. No rollout flag,
   * so a person can always see and narrow what AI reads. The PUT takes the version it read in the
   * body (409 `conflict` when stale) and also accepts If-Match like every other update.
   */
  aiDataAccess: {
    get: define({
      id: "aiDataAccess.get",
      method: "GET",
      path: "ai-data-access",
      auth: "user",
      ownership: "user",
      group: "mcp-tokens",
      response: AiDataAccessResponse,
      etag: "read",
    }),
    update: define({
      id: "aiDataAccess.update",
      method: "PUT",
      path: "ai-data-access",
      auth: "user",
      ownership: "user",
      body: UpdateAiDataAccessRequest,
      group: "mcp-tokens",
      response: AiDataAccessResponse,
      etag: "conditional",
    }),
  },
  session: {
    /**
     * The mobile app's own sign-out (E12 S2b): ends the caller's WorkOS session with no browser. No
     * body; the session id comes only from the verified token's `sid` claim. Open to a caller who
     * has not agreed to the terms, since that screen offers Sign out. 503
     * `service_unavailable` when WorkOS could not end it.
     */
    signOut: define({
      id: "session.signOut",
      method: "POST",
      path: "session/sign-out",
      auth: "user",
      ownership: "user",
      group: "app",
      status: 204,
    }),
    /** As `signOut`, for every session the caller has, their own last. */
    signOutEverywhere: define({
      id: "session.signOutEverywhere",
      method: "POST",
      path: "session/sign-out-everywhere",
      auth: "user",
      ownership: "user",
      group: "app",
      status: 204,
    }),
  },
  /** Signing in with an emailed code on Flump's own pages. All public: nobody is signed in yet. */
  signIn: {
    mode: define({
      id: "signIn.mode",
      method: "GET",
      path: "sign-in",
      auth: "public",
      ownership: "none",
      group: "app",
      response: SignInModeResponse,
    }),
    /**
     * Emails a code and answers with a ticket, alike whether or not there is an account. 404 while
     * `mode` says off; otherwise a refusal has a `SignInRefusal` code.
     */
    sendCode: define({
      id: "signIn.sendCode",
      method: "POST",
      path: "sign-in/code",
      auth: "public",
      ownership: "none",
      status: 200,
      group: "app",
      body: SendSignInCodeRequest,
      response: SendSignInCodeResponse,
    }),
    /** The code and its ticket for WorkOS's tokens. Refusals as above. */
    checkCode: define({
      id: "signIn.checkCode",
      method: "POST",
      path: "sign-in/session",
      auth: "public",
      ownership: "none",
      status: 200,
      group: "app",
      body: CheckSignInCodeRequest,
      response: CheckSignInCodeResponse,
    }),
  },
  beta: {
    /** Admin only (`BETA_ADMIN_USER_IDS`); everyone else gets the 404 of an unknown route. */
    adminStatus: define({
      id: "beta.adminStatus",
      method: "GET",
      path: "beta/admin",
      auth: "user",
      ownership: "none",
      group: "beta",
      response: BetaAdminStatusResponse,
    }),
    /**
     * Legal change emails (20 Dec 2026), admin only: counts (`dryRun`) or emails one batch about the
     * newest terms or privacy version. A batch with no ETag, so POST returning 200. 503
     * `mail_not_configured` for a real send while email is off; 409 `notice_not_ready` when the
     * version has no change summary or a send is already running; 502 `mail_rejected` when the
     * provider refuses the send itself (a bad key, a domain not verified) and the batch stopped.
     */
    sendLegalNotices: define({
      id: "beta.sendLegalNotices",
      method: "POST",
      path: "beta/admin/legal-notices",
      auth: "user",
      ownership: "none",
      status: 200,
      body: SendLegalNoticesRequest,
      group: "beta",
      response: SendLegalNoticesResponse,
    }),
  },
  /**
   * "Send feedback" (spec 11 Dec 2026). Sending is any signed-in member, strictly rate limited
   * (`feedbackSubmit`). The inbox routes are admin only (`BETA_ADMIN_USER_IDS`); everyone else gets
   * the 404 of an unknown route.
   */
  feedback: {
    create: define({
      id: "feedback.create",
      method: "POST",
      status: 201,
      path: "feedback",
      auth: "user",
      ownership: "user",
      body: CreateFeedbackRequest,
      group: "feedback",
      response: CreateFeedbackResponse,
    }),
    adminList: define({
      id: "feedback.adminList",
      method: "GET",
      path: "beta/admin/feedback",
      auth: "user",
      ownership: "none",
      query: FeedbackListQuery,
      group: "feedback",
      response: FeedbackReportListResponse,
    }),
    adminUpdate: define({
      id: "feedback.adminUpdate",
      method: "PATCH",
      path: "beta/admin/feedback/:id",
      auth: "user",
      ownership: "none",
      params: IdParams,
      body: UpdateFeedbackReportRequest,
      group: "feedback",
      response: FeedbackReportDto,
      etag: "conditional",
    }),
    adminDelete: define({
      id: "feedback.adminDelete",
      method: "DELETE",
      path: "beta/admin/feedback/:id",
      auth: "user",
      ownership: "none",
      params: IdParams,
      group: "feedback",
      response: BetaAdminDeleteResponse,
    }),
  },
  features: {
    /**
     * The rollout flags switched on for the caller. In the `profile` group, so turning it on needs
     * no new enforce group. Never gated by a flag itself.
     */
    list: define({
      id: "features.list",
      method: "GET",
      path: "features",
      auth: "user",
      ownership: "none",
      group: "profile",
      response: FeatureListResponse,
    }),
    /**
     * The areas on for everyone, read with no sign-in (the marketing site). Area keys only, no
     * user data; cached briefly by the backend and by any cache in between.
     */
    publicList: define({
      id: "features.publicList",
      method: "GET",
      path: "features/public",
      auth: "public",
      ownership: "none",
      group: "profile",
      response: PublicFeatureListResponse,
    }),
    /**
     * The owner's rollout page. Admin only (`BETA_ADMIN_USER_IDS`); everyone else gets the 404 of
     * an unknown route, as the beta admin routes. An unknown area key is 404 too. None of these is
     * gated by a flag itself.
     */
    adminList: define({
      id: "features.adminList",
      method: "GET",
      path: "features/admin",
      auth: "user",
      ownership: "none",
      group: "profile",
      response: AdminFeatureListResponse,
    }),
    /**
     * Sets an area's state. The review gate is advisory: moving an area up without review records
     * is allowed, as is moving it down. `If-Match` with the ETag of the area's `updatedAt`; an area
     * with no saved state has no ETag, so the first set sends none.
     */
    setState: define({
      id: "features.setState",
      method: "PUT",
      path: "features/admin/:key/state",
      auth: "user",
      ownership: "none",
      params: FeatureAdminParams,
      body: SetFeatureStateRequest,
      group: "profile",
      response: AdminFeatureDto,
      etag: "conditional",
    }),
    addReview: define({
      id: "features.addReview",
      method: "POST",
      status: 201,
      path: "features/admin/:key/reviews",
      auth: "user",
      ownership: "none",
      params: FeatureAdminParams,
      body: AddFeatureReviewRequest,
      group: "profile",
      response: FeatureReviewDto,
    }),
    deleteReview: define({
      id: "features.deleteReview",
      method: "DELETE",
      path: "features/admin/:key/reviews/:id",
      auth: "user",
      ownership: "none",
      params: FeatureReviewParams,
      group: "profile",
      response: DeleteFeatureReviewResponse,
    }),
  },
  billing: {
    /** Truthful Plus entitlement status for the signed-in caller; not behind the `plus` rollout flag. */
    entitlements: define({
      id: "billing.entitlements",
      method: "GET",
      path: "me/entitlements",
      auth: "user",
      ownership: "user",
      group: "billing",
      response: EntitlementsResponse,
    }),
    /** Creates a Stripe Checkout session for Flump Plus; gated by the `plus` rollout flag. */
    checkout: define({
      id: "billing.checkout",
      method: "POST",
      path: "billing/checkout",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "plus",
      group: "billing",
      body: CreateCheckoutRequest,
      response: BillingSessionUrlResponse,
    }),
    /**
     * Stripe's page to confirm moving the caller's single plan to the plan for two. Changes nothing
     * itself. Behind `plusForTwo`.
     */
    changeToTwo: define({
      id: "billing.changeToTwo",
      method: "POST",
      path: "billing/change-to-two",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "plusForTwo",
      group: "billing",
      body: ChangeToTwoRequest,
      response: BillingSessionUrlResponse,
    }),
    /** Creates a Stripe Billing Portal session; gated by the `plus` rollout flag. */
    portal: define({
      id: "billing.portal",
      method: "POST",
      path: "billing/portal",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "plus",
      group: "billing",
      body: CreatePortalRequest,
      response: BillingSessionUrlResponse,
    }),
    /** Stripe webhook endpoint: verified by Stripe-Signature on the raw request body. */
    stripeWebhook: define({
      id: "billing.stripeWebhook",
      method: "POST",
      path: "webhooks/stripe",
      auth: "public",
      ownership: "none",
      status: 200,
      group: "billing",
      rawBody: { contentTypes: ["application/json"], maxBytes: STRIPE_WEBHOOK_MAX_BYTES },
      response: StripeWebhookResponse,
    }),
    /**
     * RevenueCat webhook endpoint (App Store and Google Play purchases): authenticated by the shared
     * Authorization header secret, read as raw bytes and parsed only after that check.
     */
    revenueCatWebhook: define({
      id: "billing.revenueCatWebhook",
      method: "POST",
      path: "webhooks/revenuecat",
      auth: "public",
      ownership: "none",
      status: 200,
      group: "billing",
      rawBody: { contentTypes: ["application/json"], maxBytes: REVENUECAT_WEBHOOK_MAX_BYTES },
      response: RevenueCatWebhookResponse,
    }),
    /**
     * Admin-only read of the manual Flump Plus switch for the caller's own account
     * (`BETA_ADMIN_USER_IDS` only; 404 of an unknown route for everyone else). `enabled` is whether
     * the caller's manual admin grant exists, whichever grant `entitlements` names as the source.
     */
    getAdminPlus: define({
      id: "billing.getAdminPlus",
      method: "GET",
      path: "beta/admin/plus",
      auth: "user",
      ownership: "user",
      group: "billing",
      response: AdminPlusResponse,
    }),
    /**
     * Admin-only manual Flump Plus switch for the caller's own account (`BETA_ADMIN_USER_IDS`
     * only; 404 of an unknown route for everyone else). A single switch with no ETag, so POST
     * returning 200 (as POST /household/shared-accounts), never PUT without If-Match.
     */
    setAdminPlus: define({
      id: "billing.setAdminPlus",
      method: "POST",
      path: "beta/admin/plus",
      auth: "user",
      ownership: "user",
      status: 200,
      group: "billing",
      body: SetAdminPlusRequest,
      response: AdminPlusResponse,
    }),
  },
  app: {
    hello: define({
      id: "app.hello",
      method: "GET",
      path: "",
      auth: "public",
      ownership: "none",
      group: "app",
    }),
    health: define({
      id: "app.health",
      method: "GET",
      path: "health",
      auth: "public",
      ownership: "none",
      group: "app",
      response: HealthResponse,
    }),
    ready: define({
      id: "app.ready",
      method: "GET",
      path: "health/ready",
      auth: "public",
      ownership: "none",
      group: "app",
      response: ReadinessResponse,
    }),
    /** Minimum and recommended mobile client versions, read before sign-in (E12 B-A). */
    clientPolicy: define({
      id: "app.clientPolicy",
      method: "GET",
      path: "app/client-policy",
      auth: "public",
      ownership: "none",
      group: "app",
      response: ClientPolicyResponse,
    }),
  },
} as const;

/** Every route in `platformRoutes`. */
export const PLATFORM_ROUTES: ReadonlyArray<BaseRoute<PlatformGroup>> = Object.values(
  platformRoutes,
).flatMap((area) => Object.values<BaseRoute<PlatformGroup>>(area));
