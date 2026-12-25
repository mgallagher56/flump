import { z } from "zod";
import {
  AccountListQuery,
  CreateAccountRequest,
  CreateMortgageWithPropertyRequest,
  AccountGoalRequest,
  DeleteHomePairRequest,
  SaveHomePairRequest,
  UpdateAccountRequest,
} from "./domains/accounts.js";
import { AiDataAccessResponse, UpdateAiDataAccessRequest } from "./domains/ai-data-access.js";
import { AskConsentRequest, AskRequest, AskResponse, AskStatusResponse } from "./domains/ask.js";
import { ConnectBankRequest } from "./domains/bank-connections.js";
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
  AddBudgetCategoryRequest,
  CreateBudgetEntryRequest,
  UpdateBudgetEntryRequest,
} from "./domains/budget-requests.js";
import {
  BusinessCostRemovedResponse,
  BusinessPaymentRemovedResponse,
  BusinessPaymentResponse,
  RepayBusinessPaymentsRequest,
  RepayBusinessPaymentsResponse,
  SaveBusinessPaymentRequest,
  BusinessCostResponse,
  BusinessOverviewResponse,
  BusinessResponse,
  SaveBusinessCostRequest,
  SaveBusinessRequest,
} from "./domains/business.js";
import {
  CheckInRemindersResponse,
  UnsubscribeCheckInRemindersRequest,
  UpdateCheckInRemindersRequest,
} from "./domains/check-in-reminders.js";
import { ExchangeRatesParams, ExchangeRatesResponse } from "./domains/exchange-rates.js";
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
import type { FeatureKey } from "./domains/features.js";
import {
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  FeedbackListQuery,
  FeedbackReportDto,
  FeedbackReportListResponse,
  UpdateFeedbackReportRequest,
} from "./domains/feedback.js";
import {
  AcceptHouseholdInvitationResponse,
  CreateHouseholdInvitationRequest,
  CreateHouseholdInvitationResponse,
  HouseholdBudgetResponse,
  HouseholdCheckInResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdDoneResponse,
  HouseholdInvitationPreviewResponse,
  HouseholdInvitationTokenRequest,
  HouseholdResponse,
  HouseholdRetirementResponse,
  LeaveHouseholdRequest,
  HouseholdViewResponse,
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdIncomeComparisonSharingResponse,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementSharingResponse,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdRetirementTargetResponse,
  UpdateHouseholdSharedAccountPastRequest,
  UpdateHouseholdSharedAccountPastResponse,
  UpdateHouseholdSharedAccountRequest,
  UpdateHouseholdSharedAccountResponse,
  UpdateHouseholdAccountMatchRequest,
  UpdateHouseholdAccountMatchResponse,
  UpdateHouseholdSharedBudgetLineRequest,
  UpdateHouseholdSharedBudgetLineResponse,
} from "./domains/household.js";
import {
  CommitImportRequest,
  ImportIdParams,
  PreviewImportRequest,
  DiscardImportRequest,
  RevertImportRequest,
  StageImportRequest,
} from "./domains/imports.js";
import {
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  InvoiceListQuery,
  IssueInvoiceRequest,
  MarkInvoicePaidRequest,
  MarkInvoiceUnpaidRequest,
  RestoreInvoiceToDraftRequest,
  StartWorkTimerRequest,
  StopWorkTimerRequest,
  SyncInvoiceToTaxRequest,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  VoidInvoiceRequest,
  WorkLogListQuery,
} from "./domains/invoicing.js";
import { SendLegalNoticesRequest, SendLegalNoticesResponse } from "./domains/legal-notices.js";
import { ApproveMcpConnectionRequest, CreateMcpTokenRequest } from "./domains/mcp-tokens.js";
import {
  ConfirmNewsEmailsRequest,
  NewsEmailsResponse,
  RequestNewsEmailsRequest,
  RESEND_WEBHOOK_MAX_BYTES,
  ResendWebhookResponse,
  UpdateNewsEmailsRequest,
} from "./domains/news-emails.js";
import {
  PlanListResponse,
  PlanRemovedResponse,
  PlanResponse,
  SavePlanRequest,
} from "./domains/plans.js";
import {
  AcceptPlusInvitationResponse,
  CreatePlusInvitationRequest,
  CreatePlusInvitationResponse,
  PlusInvitationPreviewResponse,
  PlusInvitationTokenRequest,
  PlusSharingDoneResponse,
  PlusSharingEmptyRequest,
  PlusSharingResponse,
} from "./domains/plus-sharing.js";
import {
  AcceptTermsRequest,
  AccountExportSummaryResponse,
  ConfirmEmailChangeRequest,
  ConfirmEmailChangeResponse,
  CreatePayHistoryRequest,
  CreatePayHoursRequest,
  DeleteUserRequest,
  LegalDocumentParams,
  ResetFinancialDataRequest,
  StartEmailChangeRequest,
  StartEmailChangeResponse,
  UpdatePayHistoryRequest,
} from "./domains/profile.js";
import {
  ReadReceiptQuery,
  ReadReceiptResponse,
  ReceiptReadingConsentRequest,
  ReceiptReadingStatusResponse,
} from "./domains/receipt-reading.js";
import { UpsertRetirementPlanRequest } from "./domains/retirement.js";
import {
  CheckSignInCodeRequest,
  CheckSignInCodeResponse,
  SendSignInCodeRequest,
  SendSignInCodeResponse,
  SignInModeResponse,
} from "./domains/sign-in.js";
import { SnapshotMonthParams, UpsertSnapshotRequest } from "./domains/snapshots.js";
import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  JoinSplitGroupRequest,
  JoinSplitGroupResponse,
  LeaveSplitGroupRequest,
  LeaveSplitGroupResponse,
  OpenSplitLinkRequest,
  RestoreSplitCostRequest,
  SharedSplitGroupResponse,
  SplitActivityResponse,
  SplitCostParams,
  SplitCostResponse,
  SplitGroupListResponse,
  SplitGroupParams,
  SplitGroupResponse,
  SplitLinkResponse,
  SplitPaymentParams,
  SplitPaymentResponse,
  SplitPersonParams,
  SplitPersonRequest,
  SplitPersonResponse,
  SplitRemovedResponse,
  TurnOnSplitLinkRequest,
  UpdateSplitCostRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "./domains/split-costs.js";
import {
  BulkCreateTaxRecordsRequest,
  BulkDeleteTaxRecordsRequest,
  CreateTaxRecordRequest,
  RECEIPT_IMAGE_MIME_TYPES,
  RECEIPT_MAX_IMAGE_BYTES,
  RECEIPT_MAX_PDF_BYTES,
  RECEIPT_MIME_TYPES,
  UpdateTaxRecordRequest,
} from "./domains/tax.js";
import { UpdateChecklistRequest, UpdateProfileRequest } from "./domains/update-profile.js";
import {
  GiveViewAccessRequest,
  GiveViewAccessResponse,
  OpenViewAccessRequest,
  OpenViewAccessResponse,
  PreviewViewAccessRequest,
  UpdateViewAccessRequest,
  ViewAccessDoneResponse,
  ViewAccessDto,
  ViewAccessEmptyRequest,
  ViewAccessFiguresDto,
  ViewAccessListResponse,
  ViewedAccessListResponse,
  ViewedAccessResponse,
} from "./domains/view-access.js";
import { pageQuery } from "./pagination.js";
import type { PageKind } from "./pagination.js";
import { Uuid } from "./primitives.js";
import {
  AcceptTermsResponse,
  AccountDetailListResponse,
  AccountGoalListResponse,
  AccountGoalResponse,
  AccountListResponse,
  AccountResponse,
  AddBudgetCategoryResponse,
  AdminPlusResponse,
  BankConnectionCapabilityResponse,
  BankConnectionListResponse,
  BillingSessionUrlResponse,
  BudgetEntryListResponse,
  BudgetEntryResponse,
  ClientPolicyResponse,
  ConnectBankResponse,
  ContextPackResponse,
  CreateAccountResponse,
  CreateMcpTokenResponse,
  CreateMortgageWithPropertyResponse,
  DeleteAccountGoalResponse,
  DeleteAccountResponse,
  DeleteBankConnectionResponse,
  DeleteBudgetEntryResponse,
  DeleteHomePairResponse,
  DeleteInvoiceResponse,
  BulkDeleteTaxRecordsResponse,
  DeleteTaxRecordResponse,
  DeleteUserResponse,
  DeleteWorkLogEntryResponse,
  DiscardWorkTimerResponse,
  EntitlementsResponse,
  HealthResponse,
  ImportBatchListResponse,
  ImportBatchResponse,
  ImportPreviewResponse,
  InvoiceListResponse,
  InvoiceResponse,
  InvoicingSettingsResponse,
  LegalDocumentResponse,
  McpConnectionListResponse,
  McpConnectionResponse,
  McpInputResponse,
  McpTokenActivityListResponse,
  McpTokenListResponse,
  OAuthProtectedResourceResponse,
  ReadinessResponse,
  ResetFinancialDataResponse,
  RetirementPlanResponse,
  RevenueCatWebhookResponse,
  RevokeMcpConnectionResponse,
  RevokeMcpTokenResponse,
  SaveHomePairResponse,
  SendPasswordResetResponse,
  SnapshotCheckInsResponse,
  StopWorkTimerResponse,
  StripeWebhookResponse,
  SyncBankConnectionResponse,
  TaxRecordListResponse,
  TaxRecordResponse,
  TermsStatusResponse,
  UpdateAccountResponse,
  UpdateChecklistResponse,
  UpdateProfileResponse,
  UpsertSnapshotResponse,
  UserEmailResponse,
  UserProfileResponse,
  PayHistoryListResponse,
  PayHoursChangeResponse,
  PayHoursListResponse,
  WorkLogEntryListResponse,
  WorkLogEntryResponse,
  WorkTimerResponse,
  WorkspaceResponse,
} from "./responses.js";

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type SuccessStatus = 200 | 201 | 204;

/** The success status of a route: its `status`, else 200. */
export const successStatusOf = (route: RouteDefinition): SuccessStatus => route.status ?? 200;

export interface RouteDefinition {
  /** Stable id, `<domain>.<operation>`. Used as the key in logs and tests. */
  readonly id: string;
  readonly method: HttpMethod;
  /** Nest path template without a leading slash, for example `accounts/:id`. */
  readonly path: string;
  /**
   * `user`: WorkOS JWT guard. `public`: no auth. `pat`: the MCP transport's own authentication (a
   * personal access token, or an OAuth access token while OAuth is on).
   */
  readonly auth: "user" | "public" | "pat";
  /** `user`: rows are filtered by the caller's id. `none`: no per-user data. */
  readonly ownership: "user" | "none";
  readonly params?: z.ZodType;
  readonly query?: z.ZodType;
  readonly body?: z.ZodType;
  /**
   * A body of raw bytes instead of JSON (a receipt upload): the content types it takes and the
   * largest size. Never set together with `body`.
   */
  readonly rawBody?: { readonly contentTypes: ReadonlyArray<string>; readonly maxBytes: number };
  /**
   * The 2xx JSON body after serialisation (dates as ISO strings, decimals as numbers). Strict
   * objects, so a field the backend starts returning is a violation until the contract lists it.
   * Absent only for routes in NON_JSON_RESPONSE_ROUTES and for 204 routes, which have no body.
   */
  readonly response?: z.ZodType;
  /**
   * The success status (BE-09, M-API5). Default 200. Creates are 201; a delete with no body is
   * 204. The controller's `@HttpCode` must match (test/contract/http-status.spec.ts).
   */
  readonly status?: SuccessStatus;
  /**
   * A POST that answers 200 because it saves rows, but adds one when the body names none (the
   * combined home form). It takes an `Idempotency-Key` as a 201 create does, so a retry after a
   * lost answer never adds the row twice.
   */
  readonly mayCreate?: true;
  /** Request-schema group, for promoting groups to enforcement one at a time later. */
  readonly group: ContractGroup;
  /** Deprecated alias of another route id (kept for old clients). */
  readonly aliasOf?: string;
  /**
   * A paginated list (BE-09, M-API1): the query takes `limit` and `cursor` sized by
   * `PAGE_LIMITS[page]`, and the response carries the next cursor in `X-Next-Cursor`.
   */
  readonly page?: PageKind;
  /**
   * Resource versioning (BE-09, M7): `read` answers with an `ETag`; `conditional` also accepts
   * `If-Match` and answers 412 `precondition_failed` when the resource has changed since.
   */
  readonly etag?: "read" | "conditional";
  /**
   * The rollout flag (`domains/features.ts`) this route belongs to. While the area is off for the
   * caller, the backend answers 404 `feature_disabled` before the handler runs. Only an area's own
   * writes and its area-only reads carry one. Reads other pages build the picture from (the
   * workspace, budget and tax record lists, goals, check-ins, the retirement plan) and routes that
   * serve every area carry none, so switching one area off never breaks another. Bank sync,
   * household, Connect AI and imports also keep their older switch as a ceiling: the area is on
   * only when both allow it (apps/backend/src/features/env-ceilings.ts). Ways out stay open
   * while a flag is off, like disconnecting a bank or revoking a token: leaving a household,
   * cancelling an invitation and changing what you share carry no flag (HOUSEHOLD_ENABLED still
   * covers them), nor does leaving a Split costs group,
   * nor leaving or closing the second place on a Flump Plus plan for two, nor seeing, stopping or
   * leaving view-only access.
   */
  readonly feature?: FeatureKey;
}

/**
 * Create routes that take no `Idempotency-Key` header, each with its reason. Shrink-only.
 * - `imports.stage`: carries its own `idempotencyKey` in the body (E17).
 * - `mcpTokens.create`: the response holds the plaintext token, shown once; storing it to replay
 *   would keep a usable secret in the database.
 * - `household.createInvitation`: the response holds the raw invitation token, shown once, for the
 *   same reason (E34 C3).
 * - `plusSharing.createInvitation`: the response holds the raw link token, shown once, for the same
 *   reason.
 * - `viewAccess.give`: the response holds the raw link token, shown once, for the same reason.
 * - `bankConnections.connect`: the request body carries a bank token or OAuth code; storing an
 *   unkeyed hash of it would keep a guessable fingerprint of a credential.
 */
export const IDEMPOTENCY_EXCLUDED_ROUTES = [
  "imports.stage",
  "mcpTokens.create",
  "household.createInvitation",
  "plusSharing.createInvitation",
  "viewAccess.give",
  "bankConnections.connect",
] as const;

/**
 * Whether a route accepts the `Idempotency-Key` header: every POST that adds rows, which is each
 * 201 create not excluded above and each route that says it `mayCreate`.
 */
export const isIdempotentRoute = (route: RouteDefinition): boolean =>
  route.method === "POST" &&
  (successStatusOf(route) === 201 || route.mayCreate === true) &&
  !(IDEMPOTENCY_EXCLUDED_ROUTES as ReadonlyArray<string>).includes(route.id);

/**
 * PATCH and PUT routes that take no `If-Match`, each with its reason (BE-16, audit M7). Every
 * other update route is `etag: "conditional"`. Shrink-only.
 * - `profile.updateChecklist`: sets one named checklist step to done or not done. The client sends
 *   no figure it read earlier, so there is nothing to overwrite.
 * - `ask.setConsent`, `receiptReading.setConsent`: turn an AI feature on or off, for the reason below.
 * - `checkInReminders.update`: turns reminder emails on or off, a consent the person gives or
 *   withdraws as it stands now; the client sends no figure it read earlier, and a withdrawal must
 *   never be refused as out of date.
 * - `newsEmails.update`: joins or leaves the news list, for the same reason.
 * - `viewAccess.update`: the parts to add or take away, never the list as the client last read it, so
 *   an old page cannot put back what was removed. Showing less must never be refused as out of date.
 */
export const UNCONDITIONAL_UPDATE_ROUTES = [
  "profile.updateChecklist",
  "ask.setConsent",
  "receiptReading.setConsent",
  "checkInReminders.update",
  "newsEmails.update",
  "viewAccess.update",
] as const;

/** Whether a route accepts `If-Match` and answers 412 when the resource has changed since. */
export const isConditionalRoute = (route: RouteDefinition): boolean => route.etag === "conditional";

export const CONTRACT_GROUPS = [
  "accounts",
  "budget",
  "tax",
  "profile",
  "bank-connections",
  "snapshots",
  "imports",
  "mcp-tokens",
  "beta",
  "household",
  "feedback",
  "billing",
  "ask",
  "split-costs",
  "business",
  "plans",
  "exchange-rates",
  "view-access",
  "app",
] as const;
export type ContractGroup = (typeof CONTRACT_GROUPS)[number];

export const defineRoute = <const R extends RouteDefinition>(route: R): R => route;

const IdParams = z.strictObject({ id: Uuid });
const AnonymizeQuery = z.strictObject({ anonymize: z.string().optional() });

export const routes = {
  accounts: {
    list: defineRoute({
      id: "accounts.list",
      method: "GET",
      path: "accounts",
      auth: "user",
      ownership: "user",
      group: "accounts",
      response: AccountListResponse,
      page: "accounts",
      query: AccountListQuery,
    }),
    listDetails: defineRoute({
      id: "accounts.listDetails",
      method: "GET",
      path: "account-details",
      auth: "user",
      ownership: "user",
      group: "accounts",
      response: AccountDetailListResponse,
      page: "accountDetails",
      query: pageQuery("accountDetails"),
    }),
    get: defineRoute({
      id: "accounts.get",
      method: "GET",
      path: "accounts/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "accounts",
      response: AccountResponse,
      etag: "read",
    }),
    getDetails: defineRoute({
      id: "accounts.getDetails",
      method: "GET",
      path: "accounts/:id/details",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "accounts",
      response: AccountDetailListResponse,
      page: "accountDetails",
      query: pageQuery("accountDetails"),
    }),
    create: defineRoute({
      id: "accounts.create",
      method: "POST",
      status: 201,
      path: "accounts",
      auth: "user",
      ownership: "user",
      body: CreateAccountRequest,
      group: "accounts",
      response: CreateAccountResponse,
    }),
    createMortgageWithProperty: defineRoute({
      id: "accounts.createMortgageWithProperty",
      method: "POST",
      status: 201,
      path: "accounts/mortgage-with-property",
      auth: "user",
      ownership: "user",
      body: CreateMortgageWithPropertyRequest,
      feature: "mortgage",
      group: "accounts",
      response: CreateMortgageWithPropertyResponse,
    }),
    // No `feature`: a home saves with no mortgage. The handler refuses a mortgage while its area is
    // off. The delete is a way out, as `DELETE accounts/:id` is.
    saveHomePair: defineRoute({
      id: "accounts.saveHomePair",
      method: "POST",
      path: "accounts/home-pair",
      mayCreate: true,
      auth: "user",
      ownership: "user",
      body: SaveHomePairRequest,
      group: "accounts",
      response: SaveHomePairResponse,
    }),
    deleteHomePair: defineRoute({
      id: "accounts.deleteHomePair",
      method: "POST",
      path: "accounts/home-pair/delete",
      auth: "user",
      ownership: "user",
      body: DeleteHomePairRequest,
      group: "accounts",
      response: DeleteHomePairResponse,
    }),
    update: defineRoute({
      id: "accounts.update",
      method: "PATCH",
      path: "accounts/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: UpdateAccountRequest,
      group: "accounts",
      response: UpdateAccountResponse,
      etag: "conditional",
    }),
    remove: defineRoute({
      id: "accounts.remove",
      method: "DELETE",
      path: "accounts/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "accounts",
      response: DeleteAccountResponse,
    }),
    listGoals: defineRoute({
      id: "accounts.listGoals",
      method: "GET",
      path: "account-goals",
      auth: "user",
      ownership: "user",
      group: "accounts",
      response: AccountGoalListResponse,
    }),
    listAccountGoals: defineRoute({
      id: "accounts.listAccountGoals",
      method: "GET",
      path: "accounts/:id/goals",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "accounts",
      response: AccountGoalListResponse,
    }),
    createGoal: defineRoute({
      id: "accounts.createGoal",
      method: "POST",
      status: 201,
      path: "accounts/:id/goals",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: AccountGoalRequest,
      feature: "savingsGoals",
      group: "accounts",
      response: AccountGoalResponse,
    }),
    updateGoal: defineRoute({
      id: "accounts.updateGoal",
      method: "PATCH",
      path: "account-goals/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: AccountGoalRequest,
      feature: "savingsGoals",
      group: "accounts",
      response: AccountGoalResponse,
      etag: "conditional",
    }),
    removeGoal: defineRoute({
      id: "accounts.removeGoal",
      method: "DELETE",
      path: "account-goals/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "savingsGoals",
      group: "accounts",
      response: DeleteAccountGoalResponse,
    }),
  },
  snapshots: {
    checkIns: defineRoute({
      id: "snapshots.checkIns",
      method: "GET",
      path: "snapshots/check-ins",
      auth: "user",
      ownership: "user",
      group: "snapshots",
      response: SnapshotCheckInsResponse,
    }),
    upsert: defineRoute({
      id: "snapshots.upsert",
      method: "PUT",
      path: "snapshots/:month",
      auth: "user",
      ownership: "user",
      params: SnapshotMonthParams,
      body: UpsertSnapshotRequest,
      group: "snapshots",
      response: UpsertSnapshotResponse,
      etag: "conditional",
    }),
  },
  /**
   * Monthly check-in reminder emails (E30 PR3, 20 Dec 2026): opt-in, no figures, one-click
   * unsubscribe (D12). Not behind the `checkIn` flag: the way out (turning off, unsubscribing)
   * stays open whatever the flags say, and the apps show the switch only where the check-in shows.
   */
  checkInReminders: {
    /** The switch: whether the server can send reminders, and the person's choice. */
    get: defineRoute({
      id: "checkInReminders.get",
      method: "GET",
      path: "check-in-reminders",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: CheckInRemindersResponse,
    }),
    /**
     * Turn reminders on (with the consent wording's version) or off. 409 `reminders_unavailable`
     * when turning on while the server cannot send; 409 `consent_outdated` for another wording
     * version. Off always works.
     */
    update: defineRoute({
      id: "checkInReminders.update",
      method: "PUT",
      path: "check-in-reminders",
      auth: "user",
      ownership: "user",
      body: UpdateCheckInRemindersRequest,
      group: "profile",
      response: CheckInRemindersResponse,
    }),
    /**
     * The email's unsubscribe link, with no sign-in (the web app's /email/unsubscribe posts it):
     * turns reminders off for the token's owner. 204 whether or not the token matched, so it tells
     * nobody whether a token exists. Under the per-address ceiling every public route has.
     */
    unsubscribe: defineRoute({
      id: "checkInReminders.unsubscribe",
      method: "POST",
      path: "check-in-reminders/unsubscribe",
      auth: "public",
      ownership: "none",
      status: 204,
      body: UnsubscribeCheckInRemindersRequest,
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
    get: defineRoute({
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
    update: defineRoute({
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
    requestFromSite: defineRoute({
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
    confirm: defineRoute({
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
    resendWebhook: defineRoute({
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
  imports: {
    stage: defineRoute({
      id: "imports.stage",
      method: "POST",
      status: 201,
      path: "imports",
      auth: "user",
      ownership: "user",
      body: StageImportRequest,
      feature: "imports",
      group: "imports",
      response: ImportBatchResponse,
    }),
    list: defineRoute({
      id: "imports.list",
      method: "GET",
      path: "imports",
      auth: "user",
      ownership: "user",
      feature: "imports",
      group: "imports",
      response: ImportBatchListResponse,
      page: "imports",
      query: pageQuery("imports"),
    }),
    get: defineRoute({
      id: "imports.get",
      method: "GET",
      path: "imports/:id",
      auth: "user",
      ownership: "user",
      params: ImportIdParams,
      feature: "imports",
      group: "imports",
      response: ImportBatchResponse,
    }),
    preview: defineRoute({
      id: "imports.preview",
      method: "POST",
      path: "imports/:id/preview",
      auth: "user",
      ownership: "user",
      params: ImportIdParams,
      body: PreviewImportRequest,
      feature: "imports",
      group: "imports",
      response: ImportPreviewResponse,
    }),
    commit: defineRoute({
      id: "imports.commit",
      method: "POST",
      path: "imports/:id/commit",
      auth: "user",
      ownership: "user",
      params: ImportIdParams,
      body: CommitImportRequest,
      feature: "imports",
      group: "imports",
      response: ImportBatchResponse,
    }),
    revert: defineRoute({
      id: "imports.revert",
      method: "POST",
      path: "imports/:id/revert",
      auth: "user",
      ownership: "user",
      params: ImportIdParams,
      body: RevertImportRequest,
      feature: "imports",
      group: "imports",
      response: ImportBatchResponse,
    }),
    discard: defineRoute({
      id: "imports.discard",
      method: "POST",
      path: "imports/:id/discard",
      auth: "user",
      ownership: "user",
      params: ImportIdParams,
      body: DiscardImportRequest,
      feature: "imports",
      group: "imports",
      response: ImportBatchResponse,
    }),
  },
  bankConnections: {
    list: defineRoute({
      id: "bankConnections.list",
      method: "GET",
      path: "bank-connections",
      auth: "user",
      ownership: "user",
      group: "bank-connections",
      response: BankConnectionListResponse,
      page: "bankConnections",
      query: pageQuery("bankConnections"),
    }),
    capability: defineRoute({
      id: "bankConnections.capability",
      method: "GET",
      path: "bank-connections/capability",
      auth: "user",
      ownership: "user",
      group: "bank-connections",
      response: BankConnectionCapabilityResponse,
    }),
    connect: defineRoute({
      id: "bankConnections.connect",
      method: "POST",
      status: 201,
      path: "bank-connections",
      auth: "user",
      ownership: "user",
      body: ConnectBankRequest,
      feature: "bankSync",
      group: "bank-connections",
      response: ConnectBankResponse,
    }),
    refresh: defineRoute({
      id: "bankConnections.refresh",
      method: "POST",
      path: "bank-connections/:id/refresh",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "bankSync",
      group: "bank-connections",
      response: SyncBankConnectionResponse,
    }),
    remove: defineRoute({
      id: "bankConnections.remove",
      method: "DELETE",
      path: "bank-connections/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "bank-connections",
      response: DeleteBankConnectionResponse,
    }),
  },
  budget: {
    list: defineRoute({
      id: "budget.list",
      method: "GET",
      path: "budget-entries",
      auth: "user",
      ownership: "user",
      group: "budget",
      response: BudgetEntryListResponse,
      page: "budget",
      query: pageQuery("budget"),
    }),
    addCategory: defineRoute({
      id: "budget.addCategory",
      method: "POST",
      status: 201,
      path: "budget-entries/categories",
      auth: "user",
      ownership: "user",
      body: AddBudgetCategoryRequest,
      feature: "budget",
      group: "budget",
      response: AddBudgetCategoryResponse,
    }),
    create: defineRoute({
      id: "budget.create",
      method: "POST",
      status: 201,
      path: "budget-entries",
      auth: "user",
      ownership: "user",
      body: CreateBudgetEntryRequest,
      feature: "budget",
      group: "budget",
      response: BudgetEntryResponse,
    }),
    update: defineRoute({
      id: "budget.update",
      method: "PATCH",
      path: "budget-entries/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: UpdateBudgetEntryRequest,
      feature: "budget",
      group: "budget",
      response: BudgetEntryResponse,
      etag: "conditional",
    }),
    remove: defineRoute({
      id: "budget.remove",
      method: "DELETE",
      path: "budget-entries/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "budget",
      group: "budget",
      response: DeleteBudgetEntryResponse,
    }),
  },
  tax: {
    list: defineRoute({
      id: "tax.list",
      method: "GET",
      path: "tax-records",
      auth: "user",
      ownership: "user",
      group: "tax",
      response: TaxRecordListResponse,
      page: "tax",
      query: pageQuery("tax"),
    }),
    get: defineRoute({
      id: "tax.get",
      method: "GET",
      path: "tax-records/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "selfAssessment",
      group: "tax",
      response: TaxRecordResponse,
      etag: "read",
    }),
    receipt: defineRoute({
      id: "tax.receipt",
      method: "GET",
      path: "tax-records/:id/receipt",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "selfAssessment",
      group: "tax",
    }),
    uploadReceipt: defineRoute({
      id: "tax.uploadReceipt",
      method: "PUT",
      path: "tax-records/:id/receipt",
      auth: "user",
      ownership: "user",
      params: IdParams,
      rawBody: { contentTypes: RECEIPT_MIME_TYPES, maxBytes: RECEIPT_MAX_PDF_BYTES },
      feature: "selfAssessment",
      group: "tax",
      response: TaxRecordResponse,
      etag: "conditional",
    }),
    bulkCreate: defineRoute({
      id: "tax.bulkCreate",
      method: "POST",
      status: 201,
      path: "tax-records/bulk",
      auth: "user",
      ownership: "user",
      body: BulkCreateTaxRecordsRequest,
      feature: "selfAssessment",
      group: "tax",
      response: TaxRecordListResponse,
    }),
    bulkDelete: defineRoute({
      id: "tax.bulkDelete",
      method: "POST",
      path: "tax-records/bulk-delete",
      auth: "user",
      ownership: "user",
      body: BulkDeleteTaxRecordsRequest,
      feature: "selfAssessment",
      group: "tax",
      response: BulkDeleteTaxRecordsResponse,
    }),
    create: defineRoute({
      id: "tax.create",
      method: "POST",
      status: 201,
      path: "tax-records",
      auth: "user",
      ownership: "user",
      body: CreateTaxRecordRequest,
      feature: "selfAssessment",
      group: "tax",
      response: TaxRecordResponse,
    }),
    update: defineRoute({
      id: "tax.update",
      method: "PATCH",
      path: "tax-records/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: UpdateTaxRecordRequest,
      feature: "selfAssessment",
      group: "tax",
      response: TaxRecordResponse,
      etag: "conditional",
    }),
    remove: defineRoute({
      id: "tax.remove",
      method: "DELETE",
      path: "tax-records/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "selfAssessment",
      group: "tax",
      response: DeleteTaxRecordResponse,
    }),
  },
  invoicing: {
    getSettings: defineRoute({
      id: "invoicing.getSettings",
      method: "GET",
      path: "invoicing/settings",
      auth: "user",
      ownership: "user",
      feature: "workLog",
      group: "tax",
      response: InvoicingSettingsResponse,
      etag: "read",
    }),
    updateSettings: defineRoute({
      id: "invoicing.updateSettings",
      method: "PATCH",
      path: "invoicing/settings",
      auth: "user",
      ownership: "user",
      body: UpdateInvoicingSettingsRequest,
      feature: "workLog",
      group: "tax",
      response: InvoicingSettingsResponse,
      etag: "conditional",
    }),
    listWorkLogs: defineRoute({
      id: "invoicing.listWorkLogs",
      method: "GET",
      path: "work-logs",
      auth: "user",
      ownership: "user",
      feature: "workLog",
      group: "tax",
      response: WorkLogEntryListResponse,
      page: "workLogs",
      query: WorkLogListQuery,
    }),
    createWorkLog: defineRoute({
      id: "invoicing.createWorkLog",
      method: "POST",
      status: 201,
      path: "work-logs",
      auth: "user",
      ownership: "user",
      body: CreateWorkLogEntryRequest,
      feature: "workLog",
      group: "tax",
      response: WorkLogEntryResponse,
    }),
    updateWorkLog: defineRoute({
      id: "invoicing.updateWorkLog",
      method: "PATCH",
      path: "work-logs/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: UpdateWorkLogEntryRequest,
      feature: "workLog",
      group: "tax",
      response: WorkLogEntryResponse,
      etag: "conditional",
    }),
    removeWorkLog: defineRoute({
      id: "invoicing.removeWorkLog",
      method: "DELETE",
      path: "work-logs/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "workLog",
      group: "tax",
      response: DeleteWorkLogEntryResponse,
    }),
    getWorkTimer: defineRoute({
      id: "invoicing.getWorkTimer",
      method: "GET",
      path: "work-timer",
      auth: "user",
      ownership: "user",
      feature: "workLog",
      group: "tax",
      response: WorkTimerResponse,
    }),
    startWorkTimer: defineRoute({
      id: "invoicing.startWorkTimer",
      method: "POST",
      status: 201,
      path: "work-timer",
      auth: "user",
      ownership: "user",
      body: StartWorkTimerRequest,
      feature: "workLog",
      group: "tax",
      response: WorkTimerResponse,
    }),
    stopWorkTimer: defineRoute({
      id: "invoicing.stopWorkTimer",
      method: "POST",
      path: "work-timer/stop",
      auth: "user",
      ownership: "user",
      body: StopWorkTimerRequest,
      feature: "workLog",
      group: "tax",
      response: StopWorkTimerResponse,
    }),
    discardWorkTimer: defineRoute({
      id: "invoicing.discardWorkTimer",
      method: "DELETE",
      path: "work-timer/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "workLog",
      group: "tax",
      response: DiscardWorkTimerResponse,
    }),
    listInvoices: defineRoute({
      id: "invoicing.listInvoices",
      method: "GET",
      path: "invoices",
      auth: "user",
      ownership: "user",
      feature: "workLog",
      group: "tax",
      response: InvoiceListResponse,
      page: "invoices",
      query: InvoiceListQuery,
    }),
    getInvoice: defineRoute({
      id: "invoicing.getInvoice",
      method: "GET",
      path: "invoices/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
      etag: "read",
    }),
    createInvoice: defineRoute({
      id: "invoicing.createInvoice",
      method: "POST",
      status: 201,
      path: "invoices",
      auth: "user",
      ownership: "user",
      body: CreateInvoiceRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
    }),
    updateInvoice: defineRoute({
      id: "invoicing.updateInvoice",
      method: "PATCH",
      path: "invoices/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: UpdateInvoiceRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
      etag: "conditional",
    }),
    removeInvoice: defineRoute({
      id: "invoicing.removeInvoice",
      method: "DELETE",
      path: "invoices/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "workLog",
      group: "tax",
      response: DeleteInvoiceResponse,
    }),
    issueInvoice: defineRoute({
      id: "invoicing.issueInvoice",
      method: "POST",
      path: "invoices/:id/issue",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: IssueInvoiceRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
    }),
    markInvoicePaid: defineRoute({
      id: "invoicing.markInvoicePaid",
      method: "POST",
      path: "invoices/:id/mark-paid",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: MarkInvoicePaidRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
    }),
    markInvoiceUnpaid: defineRoute({
      id: "invoicing.markInvoiceUnpaid",
      method: "POST",
      path: "invoices/:id/mark-unpaid",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: MarkInvoiceUnpaidRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
      etag: "conditional",
    }),
    changeInvoicePaidDate: defineRoute({
      id: "invoicing.changeInvoicePaidDate",
      method: "POST",
      path: "invoices/:id/change-paid-date",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: ChangeInvoicePaidDateRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
      etag: "conditional",
    }),
    voidInvoice: defineRoute({
      id: "invoicing.voidInvoice",
      method: "POST",
      path: "invoices/:id/void",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: VoidInvoiceRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
    }),
    restoreInvoiceToDraft: defineRoute({
      id: "invoicing.restoreInvoiceToDraft",
      method: "POST",
      path: "invoices/:id/restore-draft",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: RestoreInvoiceToDraftRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
    }),
    syncInvoiceToTax: defineRoute({
      id: "invoicing.syncInvoiceToTax",
      method: "POST",
      path: "invoices/:id/sync-to-tax",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: SyncInvoiceToTaxRequest,
      feature: "workLog",
      group: "tax",
      response: InvoiceResponse,
      etag: "conditional",
    }),
  },
  retirementPlan: {
    get: defineRoute({
      id: "retirementPlan.get",
      method: "GET",
      path: "retirement-plan",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: RetirementPlanResponse,
      etag: "read",
    }),
    upsert: defineRoute({
      id: "retirementPlan.upsert",
      method: "PUT",
      path: "retirement-plan",
      auth: "user",
      ownership: "user",
      body: UpsertRetirementPlanRequest,
      feature: "retirement",
      group: "profile",
      response: RetirementPlanResponse,
      etag: "conditional",
    }),
  },
  profile: {
    get: defineRoute({
      id: "profile.get",
      method: "GET",
      path: "user-profile",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: UserProfileResponse,
      etag: "read",
    }),
    email: defineRoute({
      id: "profile.email",
      method: "GET",
      path: "user-profile/email",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: UserEmailResponse,
    }),
    update: defineRoute({
      id: "profile.update",
      method: "PATCH",
      path: "user-profile",
      auth: "user",
      ownership: "user",
      body: UpdateProfileRequest,
      group: "profile",
      response: UpdateProfileResponse,
      etag: "conditional",
    }),
    sendPasswordReset: defineRoute({
      id: "profile.sendPasswordReset",
      method: "POST",
      path: "user-profile/send-password-reset",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: SendPasswordResetResponse,
    }),
    /**
     * Sends a code to the address the person wants to sign in with. 403 `recent_login_required`;
     * 409 `email_unchanged` for the address they have; 422 `email_change_refused` when the sign-in provider refuses it.
     */
    startEmailChange: defineRoute({
      id: "profile.startEmailChange",
      method: "POST",
      path: "user-profile/email-change",
      auth: "user",
      ownership: "user",
      body: StartEmailChangeRequest,
      group: "profile",
      response: StartEmailChangeResponse,
    }),
    /** Makes the change. 422 `email_change_code_refused` for a wrong or expired code. */
    confirmEmailChange: defineRoute({
      id: "profile.confirmEmailChange",
      method: "POST",
      path: "user-profile/email-change/confirm",
      auth: "user",
      ownership: "user",
      body: ConfirmEmailChangeRequest,
      group: "profile",
      response: ConfirmEmailChangeResponse,
    }),
    resetFinancialData: defineRoute({
      id: "profile.resetFinancialData",
      method: "POST",
      path: "user-profile/reset-financial-data",
      auth: "user",
      ownership: "user",
      body: ResetFinancialDataRequest,
      group: "profile",
      response: ResetFinancialDataResponse,
    }),
    deleteUser: defineRoute({
      id: "profile.deleteUser",
      method: "DELETE",
      path: "user-profile",
      auth: "user",
      ownership: "user",
      body: DeleteUserRequest,
      group: "profile",
      response: DeleteUserResponse,
    }),
    /** Whether the caller must agree to the terms of use, and the versions to show. */
    termsStatus: defineRoute({
      id: "profile.termsStatus",
      method: "GET",
      path: "user-profile/terms-acceptance",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: TermsStatusResponse,
    }),
    /** The words of the terms of use or the privacy notice, for the phone app to show. */
    legalDocument: defineRoute({
      id: "profile.legalDocument",
      method: "GET",
      path: "user-profile/legal-documents/:document",
      auth: "user",
      ownership: "user",
      params: LegalDocumentParams,
      group: "profile",
      response: LegalDocumentResponse,
    }),
    /** Records the caller's agreement to the terms shown, with the privacy notice shown. */
    acceptTerms: defineRoute({
      id: "profile.acceptTerms",
      method: "POST",
      path: "user-profile/terms-acceptance",
      auth: "user",
      ownership: "user",
      body: AcceptTermsRequest,
      group: "profile",
      response: AcceptTermsResponse,
    }),
    export: defineRoute({
      id: "profile.export",
      method: "GET",
      path: "user-profile/export",
      auth: "user",
      ownership: "user",
      group: "profile",
    }),
    exportSummary: defineRoute({
      id: "profile.exportSummary",
      method: "GET",
      path: "user-profile/export/summary",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: AccountExportSummaryResponse,
    }),
    exportCsv: defineRoute({
      id: "profile.exportCsv",
      method: "GET",
      path: "user-profile/export/csv",
      auth: "user",
      ownership: "user",
      group: "profile",
    }),
    updateChecklist: defineRoute({
      id: "profile.updateChecklist",
      method: "PATCH",
      path: "user-profile/checklist",
      auth: "user",
      ownership: "user",
      body: UpdateChecklistRequest,
      group: "profile",
      response: UpdateChecklistResponse,
    }),
    listPayHours: defineRoute({
      id: "profile.listPayHours",
      method: "GET",
      path: "user-profile/pay-hours",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: PayHoursListResponse,
    }),
    createPayHours: defineRoute({
      id: "profile.createPayHours",
      method: "POST",
      status: 201,
      path: "user-profile/pay-hours",
      auth: "user",
      ownership: "user",
      body: CreatePayHoursRequest,
      group: "profile",
      response: PayHoursChangeResponse,
    }),
    removePayHours: defineRoute({
      id: "profile.removePayHours",
      method: "DELETE",
      path: "user-profile/pay-hours/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "profile",
      response: PayHoursChangeResponse,
    }),
    listPayHistory: defineRoute({
      id: "profile.listPayHistory",
      method: "GET",
      path: "user-profile/pay-history",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: PayHistoryListResponse,
    }),
    createPayHistory: defineRoute({
      id: "profile.createPayHistory",
      method: "POST",
      status: 201,
      path: "user-profile/pay-history",
      auth: "user",
      ownership: "user",
      body: CreatePayHistoryRequest,
      group: "profile",
      response: PayHistoryListResponse,
    }),
    updatePayHistory: defineRoute({
      id: "profile.updatePayHistory",
      method: "PATCH",
      path: "user-profile/pay-history/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: UpdatePayHistoryRequest,
      group: "profile",
      response: PayHistoryListResponse,
      etag: "conditional",
    }),
    removePayHistory: defineRoute({
      id: "profile.removePayHistory",
      method: "DELETE",
      path: "user-profile/pay-history/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "profile",
      response: PayHistoryListResponse,
    }),
  },
  mcpTokens: {
    list: defineRoute({
      id: "mcpTokens.list",
      method: "GET",
      path: "mcp-tokens",
      auth: "user",
      ownership: "user",
      group: "mcp-tokens",
      response: McpTokenListResponse,
      page: "mcpTokens",
      query: pageQuery("mcpTokens"),
    }),
    create: defineRoute({
      id: "mcpTokens.create",
      method: "POST",
      status: 201,
      path: "mcp-tokens",
      auth: "user",
      ownership: "user",
      body: CreateMcpTokenRequest,
      feature: "connectAi",
      group: "mcp-tokens",
      response: CreateMcpTokenResponse,
    }),
    revoke: defineRoute({
      id: "mcpTokens.revoke",
      method: "DELETE",
      path: "mcp-tokens/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "mcp-tokens",
      response: RevokeMcpTokenResponse,
    }),
    activity: defineRoute({
      id: "mcpTokens.activity",
      method: "GET",
      path: "mcp-tokens/:id/activity",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "mcp-tokens",
      response: McpTokenActivityListResponse,
      page: "activity",
      query: pageQuery("activity"),
    }),
    contextPack: defineRoute({
      id: "mcpTokens.contextPack",
      method: "GET",
      path: "mcp-tokens/context-pack",
      auth: "user",
      ownership: "user",
      query: AnonymizeQuery,
      feature: "connectAi",
      group: "mcp-tokens",
      response: ContextPackResponse,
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
    get: defineRoute({
      id: "aiDataAccess.get",
      method: "GET",
      path: "ai-data-access",
      auth: "user",
      ownership: "user",
      group: "mcp-tokens",
      response: AiDataAccessResponse,
      etag: "read",
    }),
    update: defineRoute({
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
  /**
   * AI apps connected through Flump sign-in (OAuth, owner 20 Dec 2026), each approved by the person
   * before it can read anything (security review, 21 Dec 2026). Signed-in sessions only:
   * the AuthGuard takes WorkOS web and phone sessions alone, so neither an AI connection token nor
   * an OAuth access token can list or disconnect connections. No rollout flag, so a person can
   * always see and disconnect what is connected.
   */
  mcpConnections: {
    list: defineRoute({
      id: "mcpConnections.list",
      method: "GET",
      path: "mcp-connections",
      auth: "user",
      ownership: "user",
      group: "mcp-tokens",
      response: McpConnectionListResponse,
      page: "mcpConnections",
      query: pageQuery("mcpConnections"),
    }),
    revoke: defineRoute({
      id: "mcpConnections.revoke",
      method: "DELETE",
      path: "mcp-connections/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      group: "mcp-tokens",
      response: RevokeMcpConnectionResponse,
    }),
    /**
     * Approves a connection waiting for approval (security review, 21 Dec 2026): until then it
     * reads nothing. 409 while nothing is shared with AI, or once it is disconnected.
     */
    approve: defineRoute({
      id: "mcpConnections.approve",
      method: "POST",
      path: "mcp-connections/:id/approve",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: ApproveMcpConnectionRequest,
      group: "mcp-tokens",
      response: McpConnectionResponse,
    }),
  },
  /**
   * RFC 9728 protected resource metadata for /mcp, at the root and in the path-suffixed forms AI
   * apps probe. Public, no user data; 404 while OAuth is off.
   */
  oauthDiscovery: {
    protectedResource: defineRoute({
      id: "oauthDiscovery.protectedResource",
      method: "GET",
      path: ".well-known/oauth-protected-resource",
      auth: "public",
      ownership: "none",
      group: "app",
      response: OAuthProtectedResourceResponse,
    }),
    protectedResourceMcp: defineRoute({
      id: "oauthDiscovery.protectedResourceMcp",
      method: "GET",
      path: ".well-known/oauth-protected-resource/mcp",
      auth: "public",
      ownership: "none",
      group: "app",
      response: OAuthProtectedResourceResponse,
    }),
    protectedResourceV1Mcp: defineRoute({
      id: "oauthDiscovery.protectedResourceV1Mcp",
      method: "GET",
      path: ".well-known/oauth-protected-resource/v1/mcp",
      auth: "public",
      ownership: "none",
      group: "app",
      response: OAuthProtectedResourceResponse,
    }),
  },
  mcp: {
    post: defineRoute({
      id: "mcp.post",
      method: "POST",
      path: "mcp",
      auth: "pat",
      ownership: "none",
      group: "app",
    }),
    get: defineRoute({
      id: "mcp.get",
      method: "GET",
      path: "mcp",
      auth: "pat",
      ownership: "none",
      group: "app",
    }),
    /**
     * The raw engine input for the token's owner, for the local (stdio) MCP server. Scope: a read
     * scope. Limited by the MCP limiters, like `mcp.post`, not by the user rate-limit classes.
     */
    input: defineRoute({
      id: "mcp.input",
      method: "GET",
      path: "mcp/input",
      auth: "pat",
      ownership: "user",
      group: "mcp-tokens",
      response: McpInputResponse,
    }),
  },
  session: {
    /**
     * The mobile app's own sign-out (E12 S2b): ends the caller's WorkOS session with no browser. No
     * body; the session id comes only from the verified token's `sid` claim. Open to a caller who
     * has not agreed to the terms, since that screen offers Sign out. 503
     * `service_unavailable` when WorkOS could not end it.
     */
    signOut: defineRoute({
      id: "session.signOut",
      method: "POST",
      path: "session/sign-out",
      auth: "user",
      ownership: "user",
      group: "app",
      status: 204,
    }),
  },
  /** Signing in with an emailed code on Flump's own pages. All public: nobody is signed in yet. */
  signIn: {
    mode: defineRoute({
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
    sendCode: defineRoute({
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
    checkCode: defineRoute({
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
    adminStatus: defineRoute({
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
    sendLegalNotices: defineRoute({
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
    create: defineRoute({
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
    adminList: defineRoute({
      id: "feedback.adminList",
      method: "GET",
      path: "beta/admin/feedback",
      auth: "user",
      ownership: "none",
      query: FeedbackListQuery,
      group: "feedback",
      response: FeedbackReportListResponse,
    }),
    adminUpdate: defineRoute({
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
    adminDelete: defineRoute({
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
  /**
   * Households (E34 C3). Behind the server's household switch, off by default everywhere: with it
   * off every route here answers like an unknown route. No route removes the other person, changes
   * their settings or reads anything of theirs except the accounts they chose to share.
   */
  household: {
    get: defineRoute({
      id: "household.get",
      method: "GET",
      path: "household",
      auth: "user",
      ownership: "user",
      feature: "household",
      group: "household",
      response: HouseholdResponse,
    }),
    /** A new link; replaces the caller's previous one. Not idempotent by key: the token is secret. */
    createInvitation: defineRoute({
      id: "household.createInvitation",
      method: "POST",
      status: 201,
      path: "household/invitations",
      auth: "user",
      ownership: "user",
      body: CreateHouseholdInvitationRequest,
      feature: "household",
      group: "household",
      response: CreateHouseholdInvitationResponse,
    }),
    cancelInvitation: defineRoute({
      id: "household.cancelInvitation",
      method: "DELETE",
      path: "household/invitations",
      auth: "user",
      ownership: "user",
      group: "household",
      response: HouseholdDoneResponse,
    }),
    /** What joining shares (nothing). Strictly rate limited with accept. */
    previewInvitation: defineRoute({
      id: "household.previewInvitation",
      method: "POST",
      path: "household/invitations/preview",
      auth: "user",
      ownership: "user",
      body: HouseholdInvitationTokenRequest,
      feature: "household",
      group: "household",
      response: HouseholdInvitationPreviewResponse,
    }),
    /** Single use; binds the household to the accepting account. Strictly rate limited. */
    acceptInvitation: defineRoute({
      id: "household.acceptInvitation",
      method: "POST",
      path: "household/invitations/accept",
      auth: "user",
      ownership: "user",
      body: HouseholdInvitationTokenRequest,
      feature: "household",
      group: "household",
      response: AcceptHouseholdInvitationResponse,
    }),
    /** Leave at once, alone; Flump tells the other person nothing (CD6, G5). */
    leave: defineRoute({
      id: "household.leave",
      method: "POST",
      path: "household/leave",
      auth: "user",
      ownership: "user",
      body: LeaveHouseholdRequest,
      group: "household",
      response: HouseholdDoneResponse,
    }),
    /**
     * Share one of the caller's own accounts with the household, or stop (E34 C4). Changing what
     * you share carries no flag, like the sharing switch. Anyone else's id is 404 like a missing id.
     */
    updateSharedAccount: defineRoute({
      id: "household.updateSharedAccount",
      method: "POST",
      path: "household/shared-accounts",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdSharedAccountRequest,
      group: "household",
      response: UpdateHouseholdSharedAccountResponse,
    }),
    /** Show, or stop showing, a shared account's balances from before the sharing began. */
    updateSharedAccountPast: defineRoute({
      id: "household.updateSharedAccountPast",
      method: "POST",
      path: "household/shared-accounts/past-balances",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdSharedAccountPastRequest,
      group: "household",
      response: UpdateHouseholdSharedAccountPastResponse,
    }),
    /** The household view: shared accounts of both members and net worth over them (E34 C4). */
    view: defineRoute({
      id: "household.view",
      method: "GET",
      path: "household/view",
      auth: "user",
      ownership: "user",
      feature: "household",
      group: "household",
      response: HouseholdViewResponse,
    }),
    /**
     * Share the caller's own retirement estimate with the household, or stop (E34 C6). Changing
     * what you share carries no flag, like the other sharing switches.
     */
    updateRetirementSharing: defineRoute({
      id: "household.updateRetirementSharing",
      method: "POST",
      path: "household/retirement-sharing",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdRetirementSharingRequest,
      group: "household",
      response: UpdateHouseholdRetirementSharingResponse,
    }),
    /**
     * Set or clear the household's yearly retirement target (E34 C6). Either member; one figure
     * sent whole, so POST without If-Match, like the sharing switches.
     */
    updateRetirementTarget: defineRoute({
      id: "household.updateRetirementTarget",
      method: "POST",
      path: "household/retirement-target",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdRetirementTargetRequest,
      feature: "household",
      group: "household",
      response: UpdateHouseholdRetirementTargetResponse,
    }),
    /** Each sharing member's estimate, the combined figure and the household target (E34 C6). */
    retirement: defineRoute({
      id: "household.retirement",
      method: "GET",
      path: "household/retirement",
      auth: "user",
      ownership: "user",
      feature: "household",
      group: "household",
      response: HouseholdRetirementResponse,
    }),
    /**
     * Let the household compare the caller's income for the Child Benefit charge, or stop (E34
     * C6). Changing what you share carries no flag, like the other sharing switches.
     */
    updateIncomeComparisonSharing: defineRoute({
      id: "household.updateIncomeComparisonSharing",
      method: "POST",
      path: "household/income-comparison-sharing",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdIncomeComparisonSharingRequest,
      group: "household",
      response: UpdateHouseholdIncomeComparisonSharingResponse,
    }),
    /** Whose income is higher, for the Child Benefit charge: one of three words or null (E34 C6). */
    childBenefitCharge: defineRoute({
      id: "household.childBenefitCharge",
      method: "GET",
      path: "household/child-benefit-charge",
      auth: "user",
      ownership: "user",
      feature: "household",
      group: "household",
      response: HouseholdChildBenefitChargeResponse,
    }),
    /**
     * Share one of the caller's own budget lines with the household, or stop (E34 C5). Changing
     * what you share carries no flag, like the other sharing switches.
     */
    updateSharedBudgetLine: defineRoute({
      id: "household.updateSharedBudgetLine",
      method: "POST",
      path: "household/shared-budget-lines",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdSharedBudgetLineRequest,
      group: "household",
      response: UpdateHouseholdSharedBudgetLineResponse,
    }),
    /** The shared budget lines of both members, their total and shared breathing room (E34 C5). */
    budget: defineRoute({
      id: "household.budget",
      method: "GET",
      path: "household/budget",
      auth: "user",
      ownership: "user",
      feature: "household",
      group: "household",
      response: HouseholdBudgetResponse,
    }),
    /** The other member's shared joint accounts and the caller's own matches to them (E34 C5). */
    checkIn: defineRoute({
      id: "household.checkIn",
      method: "GET",
      path: "household/check-in",
      auth: "user",
      ownership: "user",
      feature: "household",
      group: "household",
      response: HouseholdCheckInResponse,
    }),
    /**
     * Match one of the caller's own joint accounts to one the other member shares, or stop (E34
     * C5). Changing one's own match carries no flag, like the sharing switches.
     */
    updateAccountMatch: defineRoute({
      id: "household.updateAccountMatch",
      method: "POST",
      path: "household/account-matches",
      auth: "user",
      ownership: "user",
      body: UpdateHouseholdAccountMatchRequest,
      group: "household",
      response: UpdateHouseholdAccountMatchResponse,
    }),
  },
  workspace: {
    /**
     * The rows the financial picture is built from (profile, accounts with their monthly values,
     * budget lines, tax records) in one read-only transaction: one call per web page instead of
     * one per table. Each list is its list route's first page with that route's next cursor, so
     * nothing is cut short. In the `profile` group, so turning it on needs no new enforce group.
     */
    get: defineRoute({
      id: "workspace.get",
      method: "GET",
      path: "workspace",
      auth: "user",
      ownership: "user",
      group: "profile",
      response: WorkspaceResponse,
    }),
  },
  features: {
    /**
     * The rollout flags switched on for the caller. In the `profile` group, so turning it on needs
     * no new enforce group. Never gated by a flag itself.
     */
    list: defineRoute({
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
    publicList: defineRoute({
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
    adminList: defineRoute({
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
    setState: defineRoute({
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
    addReview: defineRoute({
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
    deleteReview: defineRoute({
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
    entitlements: defineRoute({
      id: "billing.entitlements",
      method: "GET",
      path: "me/entitlements",
      auth: "user",
      ownership: "user",
      group: "billing",
      response: EntitlementsResponse,
    }),
    /** Creates a Stripe Checkout session for Flump Plus; gated by the `plus` rollout flag. */
    checkout: defineRoute({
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
    changeToTwo: defineRoute({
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
    portal: defineRoute({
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
    stripeWebhook: defineRoute({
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
    revenueCatWebhook: defineRoute({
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
    getAdminPlus: defineRoute({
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
    setAdminPlus: defineRoute({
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
  /**
   * Flump Plus for two (docs/audit/plans/plus-for-two-plan.md): the second place on a plan one
   * person pays for. Nothing here names the other person. Making, opening and accepting a link sit
   * behind `plusForTwo`; the read and the ways out do not.
   */
  plusSharing: {
    /** The caller's own side, as the payer and as the second person. */
    get: defineRoute({
      id: "plusSharing.get",
      method: "GET",
      path: "plus-sharing",
      auth: "user",
      ownership: "user",
      group: "billing",
      response: PlusSharingResponse,
    }),
    /** A new link; replaces the previous one. Not idempotent by key: the token is secret. */
    createInvitation: defineRoute({
      id: "plusSharing.createInvitation",
      method: "POST",
      path: "plus-sharing/invitations",
      auth: "user",
      ownership: "user",
      status: 201,
      feature: "plusForTwo",
      group: "billing",
      body: CreatePlusInvitationRequest,
      response: CreatePlusInvitationResponse,
    }),
    /** Cancels the caller's open link. */
    cancelInvitation: defineRoute({
      id: "plusSharing.cancelInvitation",
      method: "DELETE",
      path: "plus-sharing/invitations",
      auth: "user",
      ownership: "user",
      group: "billing",
      response: PlusSharingDoneResponse,
    }),
    /** Whether the link can be used, without using it up. Strictly rate limited with accept. */
    previewInvitation: defineRoute({
      id: "plusSharing.previewInvitation",
      method: "POST",
      path: "plus-sharing/invitations/preview",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "plusForTwo",
      group: "billing",
      body: PlusInvitationTokenRequest,
      response: PlusInvitationPreviewResponse,
    }),
    /** Single use; gives the second place to the accepting account. Strictly rate limited. */
    acceptInvitation: defineRoute({
      id: "plusSharing.acceptInvitation",
      method: "POST",
      path: "plus-sharing/invitations/accept",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "plusForTwo",
      group: "billing",
      body: PlusInvitationTokenRequest,
      response: AcceptPlusInvitationResponse,
    }),
    /** The payer ends the second place, with notice. Repeating it moves nothing. */
    remove: defineRoute({
      id: "plusSharing.remove",
      method: "POST",
      path: "plus-sharing/remove",
      auth: "user",
      ownership: "user",
      status: 200,
      group: "billing",
      body: PlusSharingEmptyRequest,
      response: PlusSharingDoneResponse,
    }),
    /** The second person gives up their place, at once. */
    leave: defineRoute({
      id: "plusSharing.leave",
      method: "POST",
      path: "plus-sharing/leave",
      auth: "user",
      ownership: "user",
      status: 200,
      group: "billing",
      body: PlusSharingEmptyRequest,
      response: PlusSharingDoneResponse,
    }),
  },
  /**
   * View-only access the caller has given (docs/legal/dpia-view-only-access.md). Giving, changing
   * and trying it out sit behind `viewAccess`; seeing who has it and stopping it do not.
   */
  viewAccess: {
    list: defineRoute({
      id: "viewAccess.list",
      method: "GET",
      path: "view-access",
      auth: "user",
      ownership: "user",
      group: "view-access",
      response: ViewAccessListResponse,
    }),
    /** The link's token is in this answer and nowhere else. Not idempotent by key: it is secret. */
    give: defineRoute({
      id: "viewAccess.give",
      method: "POST",
      path: "view-access",
      auth: "user",
      ownership: "user",
      status: 201,
      feature: "viewAccess",
      group: "view-access",
      body: GiveViewAccessRequest,
      response: GiveViewAccessResponse,
    }),
    /** The caller's own figures, exactly as a viewer with this choice would be sent them. */
    preview: defineRoute({
      id: "viewAccess.preview",
      method: "POST",
      path: "view-access/preview",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "viewAccess",
      group: "view-access",
      body: PreviewViewAccessRequest,
      response: ViewAccessFiguresDto,
    }),
    update: defineRoute({
      id: "viewAccess.update",
      method: "PATCH",
      path: "view-access/:id",
      auth: "user",
      ownership: "user",
      feature: "viewAccess",
      group: "view-access",
      params: IdParams,
      body: UpdateViewAccessRequest,
      response: ViewAccessDto,
    }),
    /** Ends it at once. Never asks for a recent sign-in, and nobody is told. */
    stop: defineRoute({
      id: "viewAccess.stop",
      method: "POST",
      path: "view-access/:id/stop",
      auth: "user",
      ownership: "user",
      status: 200,
      group: "view-access",
      params: IdParams,
      body: ViewAccessEmptyRequest,
      response: ViewAccessDoneResponse,
    }),
  },
  /**
   * View-only access other people have given the caller. The only routes that read another person's
   * figures by it: they find the access first and send only the parts that were ticked. Signed-in
   * sessions only; an AI connection token is never accepted.
   */
  viewedAccess: {
    list: defineRoute({
      id: "viewedAccess.list",
      method: "GET",
      path: "viewed-access",
      auth: "user",
      ownership: "user",
      group: "view-access",
      response: ViewedAccessListResponse,
    }),
    /** Single use, for the confirmed address the giver typed. Strictly rate limited. */
    open: defineRoute({
      id: "viewedAccess.open",
      method: "POST",
      path: "viewed-access/open",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "viewAccess",
      group: "view-access",
      body: OpenViewAccessRequest,
      response: OpenViewAccessResponse,
    }),
    look: defineRoute({
      id: "viewedAccess.look",
      method: "GET",
      path: "viewed-access/:id",
      auth: "user",
      ownership: "user",
      feature: "viewAccess",
      group: "view-access",
      params: IdParams,
      response: ViewedAccessResponse,
    }),
    /** The viewer ends it. The same answer when there was nothing left to end. */
    leave: defineRoute({
      id: "viewedAccess.leave",
      method: "POST",
      path: "viewed-access/:id/leave",
      auth: "user",
      ownership: "user",
      status: 200,
      group: "view-access",
      params: IdParams,
      body: ViewAccessEmptyRequest,
      response: ViewAccessDoneResponse,
    }),
  },
  /**
   * In-app AI questions (design 19 Dec 2026). Signed-in sessions only: an AI connection token is
   * never accepted (these routes sit behind the AuthGuard, which takes WorkOS sessions alone).
   * Asking is behind the `ask` flag; the status read and turning answers off carry no flag, so the
   * way out stays open while the area is off.
   */
  ask: {
    ask: defineRoute({
      id: "ask.ask",
      method: "POST",
      path: "ask",
      auth: "user",
      ownership: "user",
      status: 200,
      feature: "ask",
      group: "ask",
      body: AskRequest,
      response: AskResponse,
    }),
    status: defineRoute({
      id: "ask.status",
      method: "GET",
      path: "ask/status",
      auth: "user",
      ownership: "user",
      group: "ask",
      response: AskStatusResponse,
    }),
    setConsent: defineRoute({
      id: "ask.setConsent",
      method: "PUT",
      path: "me/ask-consent",
      auth: "user",
      ownership: "user",
      group: "ask",
      body: AskConsentRequest,
      response: AskStatusResponse,
    }),
  },
  /**
   * Reading a receipt into an expense draft with AI (22 Dec 2026). Signed-in sessions only, as for
   * `ask`. Reading is behind the `receiptReading` flag; the status read and turning it off carry no
   * flag, so the way out stays open while the area is off.
   */
  receiptReading: {
    read: defineRoute({
      id: "receiptReading.read",
      method: "POST",
      path: "tax-records/read-receipt",
      auth: "user",
      ownership: "user",
      status: 200,
      query: ReadReceiptQuery,
      rawBody: { contentTypes: RECEIPT_IMAGE_MIME_TYPES, maxBytes: RECEIPT_MAX_IMAGE_BYTES },
      feature: "receiptReading",
      group: "tax",
      response: ReadReceiptResponse,
    }),
    status: defineRoute({
      id: "receiptReading.status",
      method: "GET",
      path: "receipt-reading/status",
      auth: "user",
      ownership: "user",
      group: "tax",
      response: ReceiptReadingStatusResponse,
    }),
    setConsent: defineRoute({
      id: "receiptReading.setConsent",
      method: "PUT",
      path: "me/receipt-reading-consent",
      auth: "user",
      ownership: "user",
      group: "tax",
      body: ReceiptReadingConsentRequest,
      response: ReceiptReadingStatusResponse,
    }),
  },
  app: {
    hello: defineRoute({
      id: "app.hello",
      method: "GET",
      path: "",
      auth: "public",
      ownership: "none",
      group: "app",
    }),
    health: defineRoute({
      id: "app.health",
      method: "GET",
      path: "health",
      auth: "public",
      ownership: "none",
      group: "app",
      response: HealthResponse,
    }),
    ready: defineRoute({
      id: "app.ready",
      method: "GET",
      path: "health/ready",
      auth: "public",
      ownership: "none",
      group: "app",
      response: ReadinessResponse,
    }),
    /** Minimum and recommended mobile client versions, read before sign-in (E12 B-A). */
    clientPolicy: defineRoute({
      id: "app.clientPolicy",
      method: "GET",
      path: "app/client-policy",
      auth: "public",
      ownership: "none",
      group: "app",
      response: ClientPolicyResponse,
    }),
  },
  /**
   * Split costs. Free for everyone, always (owner, 22 December 2026). Leaving a group stays open
   * while the area is off, as a way out.
   */
  splitCosts: {
    listGroups: defineRoute({
      id: "splitCosts.listGroups",
      method: "GET",
      path: "split-groups",
      auth: "user",
      ownership: "user",
      feature: "splitCosts",
      group: "split-costs",
      response: SplitGroupListResponse,
    }),
    createGroup: defineRoute({
      id: "splitCosts.createGroup",
      method: "POST",
      status: 201,
      path: "split-groups",
      auth: "user",
      ownership: "user",
      body: CreateSplitGroupRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitGroupResponse,
    }),
    getGroup: defineRoute({
      id: "splitCosts.getGroup",
      method: "GET",
      path: "split-groups/:id",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      etag: "read",
      feature: "splitCosts",
      group: "split-costs",
      response: SplitGroupResponse,
    }),
    updateGroup: defineRoute({
      id: "splitCosts.updateGroup",
      method: "PATCH",
      path: "split-groups/:id",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      body: UpdateSplitGroupRequest,
      etag: "conditional",
      feature: "splitCosts",
      group: "split-costs",
      response: SplitGroupResponse,
    }),
    leaveGroup: defineRoute({
      id: "splitCosts.leaveGroup",
      method: "POST",
      path: "split-groups/:id/leave",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      body: LeaveSplitGroupRequest,
      group: "split-costs",
      response: LeaveSplitGroupResponse,
    }),
    listActivity: defineRoute({
      id: "splitCosts.listActivity",
      method: "GET",
      path: "split-groups/:id/activity",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitActivityResponse,
    }),
    addPerson: defineRoute({
      id: "splitCosts.addPerson",
      method: "POST",
      status: 201,
      path: "split-groups/:id/people",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      body: SplitPersonRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitPersonResponse,
    }),
    updatePerson: defineRoute({
      id: "splitCosts.updatePerson",
      method: "PATCH",
      path: "split-groups/:id/people/:personId",
      auth: "user",
      ownership: "user",
      params: SplitPersonParams,
      body: UpdateSplitPersonRequest,
      etag: "conditional",
      feature: "splitCosts",
      group: "split-costs",
      response: SplitPersonResponse,
    }),
    removePerson: defineRoute({
      id: "splitCosts.removePerson",
      method: "DELETE",
      path: "split-groups/:id/people/:personId",
      auth: "user",
      ownership: "user",
      params: SplitPersonParams,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitRemovedResponse,
    }),
    addCost: defineRoute({
      id: "splitCosts.addCost",
      method: "POST",
      status: 201,
      path: "split-groups/:id/costs",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      body: AddSplitCostRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitCostResponse,
    }),
    updateCost: defineRoute({
      id: "splitCosts.updateCost",
      method: "PATCH",
      path: "split-groups/:id/costs/:costId",
      auth: "user",
      ownership: "user",
      params: SplitCostParams,
      body: UpdateSplitCostRequest,
      etag: "conditional",
      feature: "splitCosts",
      group: "split-costs",
      response: SplitCostResponse,
    }),
    deleteCost: defineRoute({
      id: "splitCosts.deleteCost",
      method: "DELETE",
      path: "split-groups/:id/costs/:costId",
      auth: "user",
      ownership: "user",
      params: SplitCostParams,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitRemovedResponse,
    }),
    restoreCost: defineRoute({
      id: "splitCosts.restoreCost",
      method: "POST",
      path: "split-groups/:id/costs/:costId/restore",
      auth: "user",
      ownership: "user",
      params: SplitCostParams,
      body: RestoreSplitCostRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitCostResponse,
    }),
    addPayment: defineRoute({
      id: "splitCosts.addPayment",
      method: "POST",
      status: 201,
      path: "split-groups/:id/payments",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      body: AddSplitPaymentRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitPaymentResponse,
    }),
    deletePayment: defineRoute({
      id: "splitCosts.deletePayment",
      method: "DELETE",
      path: "split-groups/:id/payments/:paymentId",
      auth: "user",
      ownership: "user",
      params: SplitPaymentParams,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitRemovedResponse,
    }),
    endAccess: defineRoute({
      id: "splitCosts.endAccess",
      method: "DELETE",
      path: "split-groups/:id/people/:personId/access",
      auth: "user",
      ownership: "user",
      params: SplitPersonParams,
      etag: "conditional",
      feature: "splitCosts",
      group: "split-costs",
      response: SplitPersonResponse,
    }),
    getLink: defineRoute({
      id: "splitCosts.getLink",
      method: "GET",
      path: "split-groups/:id/link",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitLinkResponse,
    }),
    turnOnLink: defineRoute({
      id: "splitCosts.turnOnLink",
      method: "POST",
      path: "split-groups/:id/link",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      body: TurnOnSplitLinkRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitLinkResponse,
    }),
    turnOffLink: defineRoute({
      id: "splitCosts.turnOffLink",
      method: "DELETE",
      path: "split-groups/:id/link",
      auth: "user",
      ownership: "user",
      params: SplitGroupParams,
      feature: "splitCosts",
      group: "split-costs",
      response: SplitLinkResponse,
    }),
    /**
     * What a share link shows, with no account. It changes nothing. Not tagged with the flag, which
     * needs a caller to ask about: the service refuses it itself while Split costs is off.
     */
    openLink: defineRoute({
      id: "splitCosts.openLink",
      method: "POST",
      path: "split-links/open",
      auth: "public",
      ownership: "none",
      body: OpenSplitLinkRequest,
      group: "split-costs",
      response: SharedSplitGroupResponse,
    }),
    joinGroup: defineRoute({
      id: "splitCosts.joinGroup",
      method: "POST",
      path: "split-links/join",
      auth: "user",
      ownership: "user",
      body: JoinSplitGroupRequest,
      feature: "splitCosts",
      group: "split-costs",
      response: JoinSplitGroupResponse,
    }),
  },
  /** What-if plans. No route here writes to the budget. */
  plans: {
    list: defineRoute({
      id: "plans.list",
      method: "GET",
      path: "plans",
      auth: "user",
      ownership: "user",
      feature: "plans",
      group: "plans",
      response: PlanListResponse,
    }),
    create: defineRoute({
      id: "plans.create",
      method: "POST",
      status: 201,
      path: "plans",
      auth: "user",
      ownership: "user",
      body: SavePlanRequest,
      feature: "plans",
      group: "plans",
      response: PlanResponse,
    }),
    update: defineRoute({
      id: "plans.update",
      method: "PUT",
      path: "plans/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: SavePlanRequest,
      etag: "conditional",
      feature: "plans",
      group: "plans",
      response: PlanResponse,
    }),
    delete: defineRoute({
      id: "plans.delete",
      method: "DELETE",
      path: "plans/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "plans",
      group: "plans",
      response: PlanRemovedResponse,
    }),
  },
  /**
   * What a small company pays for. Its own tables and its own area: nothing here is read by Budget,
   * net worth or Self Assessment.
   */
  business: {
    get: defineRoute({
      id: "business.get",
      method: "GET",
      path: "business",
      auth: "user",
      ownership: "user",
      feature: "business",
      group: "business",
      response: BusinessOverviewResponse,
    }),
    save: defineRoute({
      id: "business.save",
      method: "PUT",
      path: "business",
      auth: "user",
      ownership: "user",
      body: SaveBusinessRequest,
      etag: "conditional",
      feature: "business",
      group: "business",
      response: BusinessResponse,
    }),
    addCost: defineRoute({
      id: "business.addCost",
      method: "POST",
      status: 201,
      path: "business/costs",
      auth: "user",
      ownership: "user",
      body: SaveBusinessCostRequest,
      feature: "business",
      group: "business",
      response: BusinessCostResponse,
    }),
    updateCost: defineRoute({
      id: "business.updateCost",
      method: "PATCH",
      path: "business/costs/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: SaveBusinessCostRequest,
      etag: "conditional",
      feature: "business",
      group: "business",
      response: BusinessCostResponse,
    }),
    deleteCost: defineRoute({
      id: "business.deleteCost",
      method: "DELETE",
      path: "business/costs/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "business",
      group: "business",
      response: BusinessCostRemovedResponse,
    }),
    addPayment: defineRoute({
      id: "business.addPayment",
      method: "POST",
      status: 201,
      path: "business/payments",
      auth: "user",
      ownership: "user",
      body: SaveBusinessPaymentRequest,
      feature: "business",
      group: "business",
      response: BusinessPaymentResponse,
    }),
    repayPayments: defineRoute({
      id: "business.repayPayments",
      method: "POST",
      status: 200,
      path: "business/payments/repaid",
      auth: "user",
      ownership: "user",
      body: RepayBusinessPaymentsRequest,
      feature: "business",
      group: "business",
      response: RepayBusinessPaymentsResponse,
    }),
    updatePayment: defineRoute({
      id: "business.updatePayment",
      method: "PATCH",
      path: "business/payments/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      body: SaveBusinessPaymentRequest,
      etag: "conditional",
      feature: "business",
      group: "business",
      response: BusinessPaymentResponse,
    }),
    deletePayment: defineRoute({
      id: "business.deletePayment",
      method: "DELETE",
      path: "business/payments/:id",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "business",
      group: "business",
      response: BusinessPaymentRemovedResponse,
    }),
    receipt: defineRoute({
      id: "business.receipt",
      method: "GET",
      path: "business/payments/:id/receipt",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "business",
      group: "business",
    }),
    uploadReceipt: defineRoute({
      id: "business.uploadReceipt",
      method: "PUT",
      path: "business/payments/:id/receipt",
      auth: "user",
      ownership: "user",
      params: IdParams,
      rawBody: { contentTypes: RECEIPT_MIME_TYPES, maxBytes: RECEIPT_MAX_PDF_BYTES },
      etag: "conditional",
      feature: "business",
      group: "business",
      response: BusinessPaymentResponse,
    }),
    deleteReceipt: defineRoute({
      id: "business.deleteReceipt",
      method: "DELETE",
      path: "business/payments/:id/receipt",
      auth: "user",
      ownership: "user",
      params: IdParams,
      feature: "business",
      group: "business",
      response: BusinessPaymentResponse,
    }),
  },
  /** The world's exchange rates by day, for a cost paid abroad in Group expenses. */
  exchangeRates: {
    day: defineRoute({
      id: "exchangeRates.day",
      method: "GET",
      path: "exchange-rates/:date",
      auth: "user",
      ownership: "none",
      params: ExchangeRatesParams,
      feature: "splitCosts",
      group: "exchange-rates",
      response: ExchangeRatesResponse,
    }),
  },
} as const;

/**
 * Routes whose 2xx body is not JSON, so they carry no response schema. Shrink-only.
 * - `business.receipt`, `tax.receipt`: the receipt file bytes.
 * - `mcp.post`, `mcp.get`: JSON-RPC over the MCP streamable transport, written to the raw response.
 * - `profile.export`, `profile.exportCsv`: streamed JSON/CSV download attachments.
 * - `app.hello`: a plain-text banner.
 */
export const NON_JSON_RESPONSE_ROUTES = [
  "app.hello",
  "business.receipt",
  "mcp.get",
  "mcp.post",
  "profile.export",
  "profile.exportCsv",
  "tax.receipt",
] as const;

export const allRoutes: ReadonlyArray<RouteDefinition> = Object.values(routes).flatMap((group) =>
  Object.values<RouteDefinition>(group),
);

/** Look up a route by its HTTP method and Nest path template (no leading slash). */
export const findRoute = (method: string, path: string): RouteDefinition | undefined =>
  allRoutes.find((route) => route.method === method && route.path === path);
