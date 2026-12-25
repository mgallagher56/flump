import {
  BusinessCostRemovedResponse,
  BusinessCostResponse,
  BusinessDateRemovedResponse,
  BusinessDateResponse,
  BusinessDoneResponse,
  BusinessMoneyInRemovedResponse,
  BusinessMoneyInResponse,
  BusinessOverviewResponse,
  BusinessPaymentRemovedResponse,
  BusinessPaymentResponse,
  BusinessPersonRemovedResponse,
  BusinessPersonResponse,
  BusinessResponse,
  CloseBusinessRequest,
  CreateBusinessInvitationResponse,
  RepayBusinessPaymentsRequest,
  RepayBusinessPaymentsResponse,
  SaveBusinessBalanceRequest,
  SaveBusinessCostRequest,
  SaveBusinessDateRequest,
  SaveBusinessMoneyInRequest,
  SaveBusinessPaymentRequest,
  SaveBusinessPersonRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import { businessRefusedLine } from "@flump/copy/business";
import { BUSINESS_INVITE } from "@flump/copy/businessPeople";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { RECEIPT } from "@flump/copy/selfAssessment";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data } from "react-router";
import { isPlusRefusal } from "~/features/plus/plusPrompt";
import { expectedOrigin } from "~/security/csrf.server";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { ifMatchFromForm, REFUSED_STATUS, versionEtag } from "~/services/conflict";
import { receiptFileFrom, receiptUpload, receiptUploadError } from "~/services/receipts.server";
import { forgetRootBusiness } from "~/services/root-business.server";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { londonDate } from "~/utils/londonMonth";
import { BUSINESS_INTENTS, BUSINESS_JOIN_PATH } from "./business";
import type { BusinessIntent, BusinessInvitationAnswer } from "./business";

async function tokenOf(args: LoaderFunctionArgs | ActionFunctionArgs): Promise<string> {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  return requireAccessToken({ accessToken });
}

/** `/app/business`: the business, its costs, and today on the London clock for the next dates. */
export async function loadBusiness(args: LoaderFunctionArgs) {
  const accessToken = await tokenOf(args);
  const overview = await backendFetch("/business", {
    schema: BusinessOverviewResponse,
    accessToken,
    signal: args.request.signal,
    method: "GET",
  }).catch(throwRouteError);
  return { ...overview, today: londonDate() };
}

/**
 * Saves or takes off the receipt of a payment this action has just saved, for that version of it.
 * The payment is saved whatever happens here, so what goes wrong is said beside a success, and
 * sending the form again never adds the payment twice.
 */
async function saveReceipt(
  accessToken: string,
  { payment }: BusinessPaymentResponse,
  formData: FormData,
) {
  const id = encodeURIComponent(payment.id);
  const file = receiptFileFrom(formData);
  try {
    if (file) {
      await backendFetch(`/business/payments/${id}/receipt`, {
        accessToken,
        schema: BusinessPaymentResponse,
        method: "PUT",
        ...(await receiptUpload(file)),
        ifMatch: versionEtag(payment.updatedAt),
      });
    } else if (formData.get("receiptClear") === "1" && payment.receiptFilename !== null) {
      await backendFetch(`/business/payments/${id}/receipt`, {
        accessToken,
        schema: BusinessPaymentResponse,
        method: "DELETE",
      });
    }
    return {};
  } catch (error) {
    if (isPlusRefusal(error)) {
      return { plusPrompt: "receipts" as const };
    }
    return { receiptError: file ? receiptUploadError(error) : RECEIPT.removeFailed };
  }
}

const isRecentLoginNeeded = (error: unknown): boolean =>
  error instanceof BackendError && error.status === 403 && error.code === "recent_login_required";

const isRoleChanged = (error: unknown): boolean =>
  error instanceof BackendError && error.status === 403 && error.code === "forbidden";

const invitationAnswer = (body: BusinessInvitationAnswer, status = 200) =>
  data(body, { status, headers: { "Cache-Control": "no-store" } });

async function invitationAction(
  request: Request,
  accessToken: string,
  id: string,
  intent: "create-invitation" | "cancel-invitation",
) {
  try {
    if (intent === "cancel-invitation") {
      await backendFetch(`/business/people/${id}/invitation`, {
        accessToken,
        schema: BusinessDoneResponse,
        method: "DELETE",
      });
      return invitationAnswer({ success: true });
    }
    const { token, expiresAt } = await backendFetch(`/business/people/${id}/invitation`, {
      accessToken,
      schema: CreateBusinessInvitationResponse,
      method: "POST",
      body: {},
      idempotencyKey: false,
    });
    const link = `${expectedOrigin(request)}${BUSINESS_JOIN_PATH}/${token}`;
    return invitationAnswer({ success: true, link, expiresAt });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    if (isRecentLoginNeeded(error)) {
      return invitationAnswer({ success: false, error: RECENT_LOGIN, signInAgain: true }, 403);
    }
    if (isRoleChanged(error)) {
      return invitationAnswer({ success: false, error: businessRefusedLine(intent, 403) }, 409);
    }
    const failed = BUSINESS_INVITE[intent === "create-invitation" ? "linkFailed" : "cancelFailed"];
    return invitationAnswer({ success: false, error: failed }, error.status ?? 502);
  }
}

const NAMING: ReadonlySet<BusinessIntent> = new Set([
  "save-business",
  "leave-business",
  "close-business",
]);

export async function businessAction(args: ActionFunctionArgs) {
  const accessToken = await tokenOf(args);
  const formData = await args.request.formData();
  const sent = formData.get("intent");
  const intent = BUSINESS_INTENTS.find((known) => known === sent);
  const key = String(formData.get("id") ?? "");
  const id = encodeURIComponent(key);
  const ifMatch = ifMatchFromForm(formData);
  /** The form's JSON `payload`, checked by the request schema of its route. */
  const payloadOf = <T>(schema: { parse: (input: unknown) => T }): T =>
    schema.parse(JSON.parse(String(formData.get("payload"))));

  try {
    switch (intent) {
      case "save-business": {
        try {
          await backendFetch("/business", {
            accessToken,
            schema: BusinessResponse,
            method: "PUT",
            body: payloadOf(SaveBusinessRequest),
            ifMatch,
          });
        } finally {
          // Also after a failure: a save whose answer was lost, or one refused as the name had
          // changed on another device, leaves a new name for the header to show.
          forgetRootBusiness(accessToken);
        }
        break;
      }
      case "add-cost": {
        await backendFetch("/business/costs", {
          accessToken,
          schema: BusinessCostResponse,
          method: "POST",
          body: payloadOf(SaveBusinessCostRequest),
          // The form's own key, so sending it again after a lost answer never adds it twice.
          idempotencyKey: key,
        });
        break;
      }
      case "update-cost": {
        await backendFetch(`/business/costs/${id}`, {
          accessToken,
          schema: BusinessCostResponse,
          method: "PATCH",
          body: payloadOf(SaveBusinessCostRequest),
          ifMatch,
        });
        break;
      }
      case "delete-cost": {
        await backendFetch(`/business/costs/${id}`, {
          accessToken,
          schema: BusinessCostRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "add-payment": {
        const added = await backendFetch("/business/payments", {
          accessToken,
          schema: BusinessPaymentResponse,
          method: "POST",
          body: payloadOf(SaveBusinessPaymentRequest),
          idempotencyKey: key,
        });
        return { success: true as const, ...(await saveReceipt(accessToken, added, formData)) };
      }
      case "update-payment": {
        const updated = await backendFetch(`/business/payments/${id}`, {
          accessToken,
          schema: BusinessPaymentResponse,
          method: "PATCH",
          body: payloadOf(SaveBusinessPaymentRequest),
          ifMatch,
        });
        return { success: true as const, ...(await saveReceipt(accessToken, updated, formData)) };
      }
      case "delete-payment": {
        await backendFetch(`/business/payments/${id}`, {
          accessToken,
          schema: BusinessPaymentRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "repay-payments": {
        await backendFetch("/business/payments/repaid", {
          accessToken,
          schema: RepayBusinessPaymentsResponse,
          method: "POST",
          body: payloadOf(RepayBusinessPaymentsRequest),
        });
        break;
      }
      case "save-balance": {
        await backendFetch("/business/balance", {
          accessToken,
          schema: BusinessResponse,
          method: "PUT",
          body: payloadOf(SaveBusinessBalanceRequest),
          ifMatch,
        });
        break;
      }
      case "add-date": {
        await backendFetch("/business/dates", {
          accessToken,
          schema: BusinessDateResponse,
          method: "POST",
          body: payloadOf(SaveBusinessDateRequest),
          idempotencyKey: key,
        });
        break;
      }
      case "update-date": {
        await backendFetch(`/business/dates/${id}`, {
          accessToken,
          schema: BusinessDateResponse,
          method: "PATCH",
          body: payloadOf(SaveBusinessDateRequest),
          ifMatch,
        });
        break;
      }
      case "delete-date": {
        await backendFetch(`/business/dates/${id}`, {
          accessToken,
          schema: BusinessDateRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "add-money-in": {
        await backendFetch("/business/money-in", {
          accessToken,
          schema: BusinessMoneyInResponse,
          method: "POST",
          body: payloadOf(SaveBusinessMoneyInRequest),
          idempotencyKey: key,
        });
        break;
      }
      case "update-money-in": {
        await backendFetch(`/business/money-in/${id}`, {
          accessToken,
          schema: BusinessMoneyInResponse,
          method: "PATCH",
          body: payloadOf(SaveBusinessMoneyInRequest),
          ifMatch,
        });
        break;
      }
      case "delete-money-in": {
        await backendFetch(`/business/money-in/${id}`, {
          accessToken,
          schema: BusinessMoneyInRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "add-person": {
        await backendFetch("/business/people", {
          accessToken,
          schema: BusinessPersonResponse,
          method: "POST",
          body: payloadOf(SaveBusinessPersonRequest),
          idempotencyKey: key,
        });
        break;
      }
      case "update-person": {
        await backendFetch(`/business/people/${id}`, {
          accessToken,
          schema: BusinessPersonResponse,
          method: "PATCH",
          body: payloadOf(SaveBusinessPersonRequest),
          ifMatch,
        });
        break;
      }
      case "delete-person": {
        await backendFetch(`/business/people/${id}`, {
          accessToken,
          schema: BusinessPersonRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "create-invitation":
      case "cancel-invitation": {
        return await invitationAction(args.request, accessToken, id, intent);
      }
      case "hand-over": {
        await backendFetch(`/business/people/${id}/hand-over`, {
          accessToken,
          schema: BusinessDoneResponse,
          method: "POST",
          body: {},
          idempotencyKey: false,
        });
        break;
      }
      case "leave-business": {
        try {
          await backendFetch("/business/leave", {
            accessToken,
            schema: BusinessDoneResponse,
            method: "POST",
            body: {},
            idempotencyKey: false,
          });
        } finally {
          forgetRootBusiness(accessToken);
        }
        break;
      }
      case "close-business": {
        try {
          await backendFetch("/business/close", {
            accessToken,
            schema: BusinessDoneResponse,
            method: "POST",
            body: payloadOf(CloseBusinessRequest),
            idempotencyKey: false,
          });
        } finally {
          forgetRootBusiness(accessToken);
        }
        break;
      }
      default: {
        intent satisfies undefined;
        throw new Error(`Unsupported Business intent: ${String(sent)}`);
      }
    }
    return { success: true as const, ...(NAMING.has(intent) && { reloadShell: true }) };
  } catch (error) {
    if (isRecentLoginNeeded(error)) {
      return data(
        { success: false as const, error: RECENT_LOGIN, signInAgain: true },
        { status: 403 },
      );
    }
    if (isRoleChanged(error)) {
      return data(
        { success: false as const, error: businessRefusedLine(intent, 403) },
        { status: 409 },
      );
    }
    // The forms check first, so a ZodError is a value one of them let through. Keep the form open.
    const invalid = error instanceof Error && error.name === "ZodError";
    const status = error instanceof BackendError ? error.status : undefined;
    if (invalid || REFUSED_STATUS.has(status ?? 0)) {
      return data(
        {
          success: false as const,
          error: businessRefusedLine(intent, status),
          keyUsed: status === 422,
        },
        { status: status ?? 400 },
      );
    }
    return actionErrorResponse(error);
  }
}
