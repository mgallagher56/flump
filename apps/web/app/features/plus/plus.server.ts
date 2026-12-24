import { BillingPlan, BillingSessionUrlResponse, EntitlementsResponse } from "@flump/api-contract";
import type { ErrorCode } from "@flump/api-contract";
import { data } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { isBillingIntent, isStripePage } from "./billing";
import type { BillingActionData, BillingIntent, BillingOutcome } from "./billing";
import type { PlusPromptKind } from "./plusCopy";

/** GET /me/entitlements: whether the caller has Flump Plus, until when and from where. */
export function readEntitlements(
  accessToken: string,
  signal?: AbortSignal,
): Promise<EntitlementsResponse> {
  return backendFetch("/me/entitlements", { accessToken, signal, schema: EntitlementsResponse });
}

const ALREADY_PLUS: ErrorCode = "already_plus";
const PLUS_CONFIRMING: ErrorCode = "plus_confirming";
const NO_BILLING_CUSTOMER: ErrorCode = "no_billing_customer";

const failed = (intent: BillingIntent, outcome: BillingOutcome, status: number) =>
  data<BillingActionData>({ ok: false, intent, outcome }, { status });

/** The outcome a refused billing write means, by the backend's stable code. */
function outcomeOf(error: BackendError): BillingOutcome {
  if (error.code === ALREADY_PLUS) {
    return "already_plus";
  }
  if (error.code === PLUS_CONFIRMING) {
    return "plus_confirming";
  }
  if (error.code === NO_BILLING_CUSTOMER) {
    return "no_customer";
  }
  return "failed";
}

/** Asks the backend for the Stripe page a billing write opens. */
function openStripePage(
  accessToken: string,
  intent: BillingIntent,
  plan: BillingPlan | undefined,
  forTwo: boolean,
): Promise<BillingSessionUrlResponse> {
  if (intent === "checkout") {
    return backendFetch("/billing/checkout", {
      accessToken,
      method: "POST",
      // Sent only when chosen: the backend's switch covers `people: 2`.
      body: forTwo ? { plan, people: 2 } : { plan },
      schema: BillingSessionUrlResponse,
    });
  }
  if (intent === "change-to-two") {
    return backendFetch("/billing/change-to-two", {
      accessToken,
      method: "POST",
      body: { plan },
      schema: BillingSessionUrlResponse,
    });
  }
  return backendFetch("/billing/portal", {
    accessToken,
    method: "POST",
    body: {},
    schema: BillingSessionUrlResponse,
  });
}

/**
 * The Plus page's action, also posted to by the plan section in Settings: `intent=checkout` with a
 * `plan` and, for the plan for two, `people=2` (POST /billing/checkout), `intent=change-to-two` with
 * a `plan` (POST /billing/change-to-two), or `intent=portal` (POST /billing/portal). The backend answers
 * with a Stripe page; only an https address on Stripe's host for that write (`isStripePage`) is
 * passed on. The backend's rollout gate still refuses these routes while the `plus` area is off.
 */
export async function billingAction(args: ActionFunctionArgs) {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/billing"));
  }
  const form = await args.request.formData();
  const intent = form.get("intent");
  if (!isBillingIntent(intent)) {
    return failed("checkout", "failed", 400);
  }
  const plan = BillingPlan.safeParse(form.get("plan"));
  if (intent !== "portal" && !plan.success) {
    return failed(intent, "failed", 400);
  }
  try {
    const session = await openStripePage(
      accessToken,
      intent,
      plan.data,
      form.get("people") === "2",
    );
    if (!isStripePage(intent, session.url)) {
      return failed(intent, "failed", 502);
    }
    return data<BillingActionData>({ ok: true, intent, url: session.url });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      // A redirect (sign in again, or the terms) goes on as it would from any page.
      throwRouteError(error);
    }
    return failed(intent, outcomeOf(error), error.status ?? 502);
  }
}

/** An action's answer when the backend refused a write for Plus: the page shows the prompt. */
export const plusPromptResponse = (plusPrompt: PlusPromptKind) =>
  data({ success: false as const, plusPrompt }, { status: 403 });
