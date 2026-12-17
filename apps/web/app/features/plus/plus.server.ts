import { BillingPlan, BillingSessionUrlResponse, EntitlementsResponse } from "@flump/api-contract";
import type { ErrorCode } from "@flump/api-contract";
import { data } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { getAuthSession } from "~/utils/auth.server";
import { isStripePage } from "./billing";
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
const NO_BILLING_CUSTOMER: ErrorCode = "no_billing_customer";

const failed = (intent: BillingIntent, outcome: BillingOutcome, status: number) =>
  data<BillingActionData>({ ok: false, intent, outcome }, { status });

/** The outcome a refused billing write means, by the backend's stable code. */
function outcomeOf(error: BackendError): BillingOutcome {
  if (error.code === ALREADY_PLUS) {
    return "already_plus";
  }
  if (error.code === NO_BILLING_CUSTOMER) {
    return "no_customer";
  }
  return "failed";
}

/**
 * The Plus page's action, also posted to by the plan section in Settings: `intent=checkout` with a
 * `plan` (POST /billing/checkout), or `intent=portal` (POST /billing/portal). The backend answers
 * with a Stripe page; only an https address on Stripe's host for that write (`isStripePage`) is
 * passed on. The backend's rollout gate still refuses these routes while the `plus` area is off.
 */
export async function billingAction(args: ActionFunctionArgs) {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/billing"));
  }
  const form = await args.request.formData();
  const intentField = form.get("intent");
  const intent: BillingIntent = intentField === "portal" ? "portal" : "checkout";
  if (intentField !== "checkout" && intentField !== "portal") {
    return failed(intent, "failed", 400);
  }
  const plan = BillingPlan.safeParse(form.get("plan"));
  if (intent === "checkout" && !plan.success) {
    return failed(intent, "failed", 400);
  }
  try {
    const session =
      intent === "checkout"
        ? await backendFetch("/billing/checkout", {
            accessToken,
            method: "POST",
            body: { plan: plan.data },
            schema: BillingSessionUrlResponse,
          })
        : await backendFetch("/billing/portal", {
            accessToken,
            method: "POST",
            body: {},
            schema: BillingSessionUrlResponse,
          });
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
