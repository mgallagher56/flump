/**
 * Tests only: an in-memory `/v1` behind the real `ApiClient` interface and the real query client,
 * so screens are tested through the same data door the app uses. Lives in `src/data` because only
 * this folder may name `@flump/api-client`. Nothing in the app imports it.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  BusinessInvitationTokenRequest,
  CloseBusinessRequest,
  AcceptTermsRequest,
  AccountGoalRequest,
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  BulkCreateTaxRecordsRequest,
  BulkDeleteTaxRecordsRequest,
  CreateAccountRequest,
  CreateBudgetEntryRequest,
  CreateFeedbackRequest,
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateMcpTokenRequest,
  CreateSplitGroupRequest,
  CreatePlusInvitationRequest,
  PlusInvitationTokenRequest,
  PlusSharingEmptyRequest,
  LeaveSplitGroupRequest,
  SaveBusinessBalanceRequest,
  SaveBusinessCostRequest,
  SaveBusinessDateRequest,
  SaveBusinessMoneyInRequest,
  SaveBusinessPersonRequest,
  SaveBusinessRequest,
  SplitPersonRequest,
  ApproveMcpConnectionRequest,
  UpdateAiDataAccessRequest,
  CreateMortgageWithPropertyRequest,
  DeleteHomePairRequest,
  CreateTaxRecordRequest,
  CreateWorkLogEntryRequest,
  CommitImportRequest,
  IssueInvoiceRequest,
  MarkInvoicePaidRequest,
  MarkInvoiceUnpaidRequest,
  PreviewImportRequest,
  RestoreInvoiceToDraftRequest,
  DiscardImportRequest,
  RevertImportRequest,
  SyncInvoiceToTaxRequest,
  UpdateAccountRequest,
  UpdateBudgetEntryRequest,
  UpdateInvoiceRequest,
  UpdateTaxRecordRequest,
  UpdateCheckInRemindersRequest,
  UpdateHouseholdAccountMatchRequest,
  UpdateNewsEmailsRequest,
  UpdateHouseholdIncomeComparisonSharingRequest,
  UpdateHouseholdRetirementSharingRequest,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdSharedAccountRequest,
  UpdateProfileRequest,
  UpdateWorkLogEntryRequest,
  UpsertRetirementPlanRequest,
  UpsertSnapshotRequest,
  VoidInvoiceRequest,
  SaveHomePairRequest,
  SavePlanRequest,
  ViewAccessEmptyRequest,
} from "@flump/api-contract";
import type { QueryClient } from "@tanstack/react-query";
import { cleanup } from "@testing-library/react-native";
import type { ReactNode } from "react";
import type { PictureDevice } from "../device/choosePicture";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { createAppApiClient } from "./apiClient";
import { ApiProvider } from "./ApiProvider";
import { CountryProvider } from "./CountryProvider";
import { createQueryClient } from "./queryClient";
import type { ReceiptDevice } from "./receiptFiles";
import { useSessionQueryClient } from "./sessionQueryClient";

interface FakeCall {
  method: string;
  path: string;
  body: unknown;
  /** Present only when the call sent `If-Match` (S9's profile saves). */
  ifMatch?: string;
  ifNoneMatch?: "*";
  /** Present only when the call named its own `Idempotency-Key` (S8's account adds). */
  idempotencyKey?: string;
  /** Present only when the call sent raw bytes (a receipt upload): their type and headers. */
  upload?: {
    contentType: string;
    headers?: Record<string, string>;
    bytes: unknown;
  };
}

/** A route answers with a body, or throws (use `fail`). Keyed "GET /accounts". */
export type FakeRoute = (body: unknown) => unknown | Promise<unknown>;

export function fail(
  kind: BackendError["kind"],
  status?: number,
  code?: string,
  /** The server's message, as the client keeps it for a 4xx (`BackendError.detail`). */
  detail?: string,
): never {
  const error = new BackendError(kind, "/fake", status);
  if (code) {
    error.code = code;
  }
  if (detail !== undefined) {
    error.detail = detail;
  }
  throw error;
}

/**
 * The backend's strict request schemas for the writes the app sends, by method and path. The fake
 * refuses a body the backend would refuse (as a 400), so a test cannot pass on a body the real
 * contract rejects.
 */
const REQUEST_SCHEMAS: Readonly<Record<string, { safeParse(u: unknown): { success: boolean } }>> = {
  "POST /budget-entries": CreateBudgetEntryRequest,
  "PATCH /budget-entries/:id": UpdateBudgetEntryRequest,
  "POST /accounts": CreateAccountRequest,
  "POST /accounts/mortgage-with-property": CreateMortgageWithPropertyRequest,
  "POST /accounts/home-pair": SaveHomePairRequest,
  "POST /accounts/home-pair/delete": DeleteHomePairRequest,
  "PATCH /accounts/:id": UpdateAccountRequest,
  "PATCH /user-profile": UpdateProfileRequest,
  "POST /user-profile/terms-acceptance": AcceptTermsRequest,
  "PUT /retirement-plan": UpsertRetirementPlanRequest,
  "PUT /check-in-reminders": UpdateCheckInRemindersRequest,
  "PUT /news-emails": UpdateNewsEmailsRequest,
  "PUT /snapshots/:id": UpsertSnapshotRequest,
  "POST /plans": SavePlanRequest,
  "PUT /plans/:id": SavePlanRequest,
  "POST /tax-records": CreateTaxRecordRequest,
  "PATCH /tax-records/:id": UpdateTaxRecordRequest,
  "POST /tax-records/bulk": BulkCreateTaxRecordsRequest,
  "POST /tax-records/bulk-delete": BulkDeleteTaxRecordsRequest,
  "POST /work-logs": CreateWorkLogEntryRequest,
  "PATCH /work-logs/:id": UpdateWorkLogEntryRequest,
  "POST /invoices": CreateInvoiceRequest,
  "PATCH /invoices/:id": UpdateInvoiceRequest,
  "POST /invoices/:id/issue": IssueInvoiceRequest,
  "POST /invoices/:id/mark-paid": MarkInvoicePaidRequest,
  "POST /invoices/:id/change-paid-date": ChangeInvoicePaidDateRequest,
  "POST /invoices/:id/mark-unpaid": MarkInvoiceUnpaidRequest,
  "POST /invoices/:id/void": VoidInvoiceRequest,
  "POST /invoices/:id/restore-draft": RestoreInvoiceToDraftRequest,
  "POST /invoices/:id/sync-to-tax": SyncInvoiceToTaxRequest,
  "POST /mcp-tokens": CreateMcpTokenRequest,
  "POST /mcp-connections/:id/approve": ApproveMcpConnectionRequest,
  "PUT /ai-data-access": UpdateAiDataAccessRequest,
  "POST /feedback": CreateFeedbackRequest,
  "POST /accounts/:id/goals": AccountGoalRequest,
  "PATCH /account-goals/:id": AccountGoalRequest,
  "POST /imports/:id/preview": PreviewImportRequest,
  "POST /imports/:id/commit": CommitImportRequest,
  "POST /imports/:id/revert": RevertImportRequest,
  "POST /imports/:id/discard": DiscardImportRequest,
  "PUT /business": SaveBusinessRequest,
  "POST /business/costs": SaveBusinessCostRequest,
  "PATCH /business/costs/:id": SaveBusinessCostRequest,
  "PUT /business/balance": SaveBusinessBalanceRequest,
  "POST /business/dates": SaveBusinessDateRequest,
  "PATCH /business/dates/:id": SaveBusinessDateRequest,
  "POST /business/money-in": SaveBusinessMoneyInRequest,
  "PATCH /business/money-in/:id": SaveBusinessMoneyInRequest,
  "POST /business/people": SaveBusinessPersonRequest,
  "PATCH /business/people/:id": SaveBusinessPersonRequest,
  "POST /business/invitations/preview": BusinessInvitationTokenRequest,
  "POST /business/invitations/accept": BusinessInvitationTokenRequest,
  "POST /business/close": CloseBusinessRequest,
  "POST /split-groups": CreateSplitGroupRequest,
  "POST /split-groups/:id/costs": AddSplitCostRequest,
  "POST /split-groups/:id/payments": AddSplitPaymentRequest,
  "POST /split-groups/:id/people": SplitPersonRequest,
  "POST /split-groups/:id/leave": LeaveSplitGroupRequest,
  "POST /plus-sharing/invitations": CreatePlusInvitationRequest,
  "POST /plus-sharing/invitations/preview": PlusInvitationTokenRequest,
  "POST /plus-sharing/invitations/accept": PlusInvitationTokenRequest,
  "POST /plus-sharing/remove": PlusSharingEmptyRequest,
  "POST /plus-sharing/leave": PlusSharingEmptyRequest,
  "POST /view-access/:id/stop": ViewAccessEmptyRequest,
  "POST /household/account-matches": UpdateHouseholdAccountMatchRequest,
  "POST /household/income-comparison-sharing": UpdateHouseholdIncomeComparisonSharingRequest,
  "POST /household/retirement-sharing": UpdateHouseholdRetirementSharingRequest,
  "POST /household/shared-accounts": UpdateHouseholdSharedAccountRequest,
  "POST /household/retirement-target": UpdateHouseholdRetirementTargetRequest,
};

/** One page of a list, as a route answers it for `requestPage`: the rows and the next cursor. */
interface FakePage {
  readonly fakePage: true;
  readonly data: unknown;
  readonly nextCursor: string | null;
}

/** A route's answer for one page of a list (`requestPage`): a plain array is a last page. */
export const fakePage = (data: unknown, nextCursor: string | null): FakePage => ({
  fakePage: true,
  data,
  nextCursor,
});

const isFakePage = (u: unknown): u is FakePage =>
  typeof u === "object" && u !== null && "fakePage" in u;

/** "PATCH /accounts/:id" for "PATCH /accounts/abc": the route's shape, by plain string steps. */
function routeShape(method: string, path: string): string {
  const [, first = "", second, ...rest] = path.split("/");
  if (rest.length === 1) {
    // "POST /invoices/abc/issue" -> "POST /invoices/:id/issue" when that action has a schema.
    const action = `${method} /${first}/:id/${rest[0]}`;
    return action in REQUEST_SCHEMAS ? action : `${method} ${path}`;
  }
  if (rest.length > 0) {
    return `${method} ${path}`;
  }
  if (second === undefined) {
    return `${method} /${first}`;
  }
  const named = `${method} /${first}/${second}`;
  return named in REQUEST_SCHEMAS ? named : `${method} /${first}/:id`;
}

export function fakeApi(routes: Record<string, FakeRoute>) {
  const calls: Array<FakeCall> = [];
  const request = jest.fn(
    async (
      path: string,
      options: {
        method?: string;
        body?: unknown;
        schema?: { parse(u: unknown): unknown } | null;
        allowEmpty?: boolean;
        ifMatch?: string;
        ifNoneMatch?: "*";
        idempotencyKey?: string | false;
        upload?: {
          contentType: string;
          headers?: Record<string, string>;
          bytes: unknown;
        };
      },
    ) => {
      const method = options.method ?? "GET";
      calls.push({
        method,
        path,
        body: options.body,
        ...(options.ifMatch && { ifMatch: options.ifMatch }),
        ...(options.ifNoneMatch && { ifNoneMatch: options.ifNoneMatch }),
        ...(options.idempotencyKey && {
          idempotencyKey: options.idempotencyKey,
        }),
        ...(options.upload && { upload: options.upload }),
      });
      const schema = REQUEST_SCHEMAS[routeShape(method, path)];
      if (schema && !schema.safeParse(options.body).success) {
        fail("client", 400, "validation_failed");
      }
      const route = routes[`${method} ${path}`];
      if (!route) {
        fail("not-found", 404);
      }
      const data = await route(options.body);
      // A route that answers nothing is an empty body: allowed only where the caller allows it.
      if (data === undefined && options.allowEmpty) {
        return;
      }
      if (!options.schema) {
        return data;
      }
      // As the real client: an answer its schema refuses is `bad-response` (out of step).
      try {
        return options.schema.parse(data);
      } catch {
        fail("bad-response", 200);
      }
    },
  );
  /**
   * One page of a list: the route is called with the query (its `cursor`), and answers a
   * `fakePage` or a plain array (the last page). Each page is a call, recorded with its query.
   */
  const requestPage = jest.fn(
    async <T,>(
      path: string,
      options: {
        schema: { parse(u: unknown): T };
        query?: { cursor?: string };
      },
    ): Promise<{ data: T; nextCursor: string | null }> => {
      calls.push({ method: "GET", path, body: options.query });
      const route = routes[`GET ${path}`];
      if (!route) {
        fail("not-found", 404);
      }
      const answer = await route(options.query);
      const page = isFakePage(answer) ? answer : { data: answer, nextCursor: null };
      try {
        return {
          data: options.schema.parse(page.data),
          nextCursor: page.nextCursor,
        };
      } catch {
        fail("bad-response", 200);
      }
    },
  );
  const client = {
    request,
    requestPage,
    // The same door here: `realClient` is what tells a public call from a signed-in one.
    requestPublic: request,
    getClientPolicy: jest.fn(),
  } as unknown as ApiClient;
  return { client, calls, request, requestPage };
}

/** The backend's routes that answer anybody; every other one is a 401 without a sign-in. */
const PUBLIC_PATHS: ReadonlySet<string> = new Set(["/split-links/open", "/features/public"]);

/**
 * The app's real client over a fake server, for what `fakeApi`'s own client cannot show: which
 * calls leave the phone with nobody signed in, and with what sign-in.
 */
export function realClient(
  server: Pick<ReturnType<typeof fakeApi>, "request">,
  getAccessToken: () => string | null,
) {
  /** Each call that reached the server: its path, and the sign-in sent with it. */
  const sent: Array<{ path: string; authorization: string | null }> = [];
  const client = createAppApiClient({
    apiBaseUrl: "https://api.test.invalid",
    session: { getAccessToken, refresh: async () => "ended" },
    client: { version: "1.0.0", platform: "android" },
    newIdempotencyKey: () => "key-for-tests",
    fetch: async (url, init) => {
      const { pathname, searchParams } = new URL(String(url));
      const path = pathname.replace(/^\/v1/, "");
      const headers = new Headers(init?.headers);
      const authorization = headers.get("Authorization");
      sent.push({ path, authorization });
      if (authorization === null && !PUBLIC_PATHS.has(path)) {
        return new Response(null, { status: 401 });
      }
      const body: unknown =
        typeof init?.body === "string" ? JSON.parse(init.body) : Object.fromEntries(searchParams);
      try {
        const answer: unknown = await server.request(path, {
          method: init?.method,
          body,
          ifMatch: headers.get("If-Match") ?? undefined,
          idempotencyKey: headers.get("Idempotency-Key") ?? undefined,
        });
        const page = isFakePage(answer) ? answer : { data: answer, nextCursor: null };
        return new Response(page.data === undefined ? null : JSON.stringify(page.data), {
          headers: page.nextCursor === null ? {} : { "X-Next-Cursor": page.nextCursor },
        });
      } catch (error) {
        if (error instanceof BackendError && error.status !== undefined) {
          return new Response(JSON.stringify({ code: error.code }), { status: error.status });
        }
        throw error;
      }
    },
  });
  return { client, sent };
}

const clients = new Set<QueryClient>();

// Each cache is emptied after its test: a query left in it holds a 5 minute garbage-collection
// timer, which kept the Jest process (or worker) from exiting. The screen is unmounted first (if
// RNTL's own clean-up has not done it already), then the cache is cleared, which stops the timers.
// Guarded as RNTL guards its own clean-up, so importing this file outside Jest does not throw.
if (typeof afterEach === "function") {
  afterEach(async () => {
    await cleanup();
    for (const queryClient of clients) {
      queryClient.clear();
    }
    clients.clear();
  });
}

/** The app's query client, made for one test and emptied after it. */
export function testQueryClient(): QueryClient {
  const queryClient = createQueryClient();
  clients.add(queryClient);
  return queryClient;
}

/** Where a test reads the cache `SessionData` gives now (`current`). */
export function sessionCache() {
  const seen = {
    current: testQueryClient(),
    set(client: QueryClient) {
      clients.add(client);
      seen.current = client;
    },
  };
  return seen;
}

/**
 * The data door as `DataLayer` in `app/_layout.tsx` gives it: a cache for each signed-in session.
 * The cache of the moment is handed to `seen` (`sessionCache`), so a test can read what each holds.
 */
export function SessionData({
  signedIn,
  client,
  seen,
  receipts = null,
  children,
}: {
  signedIn: boolean;
  client: ApiClient | null;
  seen: Pick<ReturnType<typeof sessionCache>, "set">;
  receipts?: ReceiptDevice | null;
  children?: ReactNode;
}) {
  const queryClient = useSessionQueryClient(signedIn);
  seen.set(queryClient);
  return (
    <ApiProvider client={client} queryClient={queryClient} receipts={receipts}>
      {children}
    </ApiProvider>
  );
}

/** Wraps a screen in the theme and the data door, with a fresh cache for each test. */
export function withApi(
  ui: ReactNode,
  client: ApiClient | null,
  queryClient: ReturnType<typeof testQueryClient> = testQueryClient(),
  receipts: ReceiptDevice | null = null,
  /** The 60 second client for committing and undoing an import; the same fake unless a test splits them. */
  importWriteClient: ApiClient | null = client,
  pictures: PictureDevice | null = null,
) {
  return {
    queryClient,
    ui: (
      <ThemeProvider scheme="light">
        <ApiProvider
          client={client}
          importWriteClient={importWriteClient}
          queryClient={queryClient}
          receipts={receipts}
          pictures={pictures}
        >
          {/* As the app shell: the country follows the profile the test answers with. */}
          <CountryProvider>{ui}</CountryProvider>
        </ApiProvider>
      </ThemeProvider>
    ),
  };
}
