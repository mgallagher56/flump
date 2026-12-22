import {
  BusinessCostRemovedResponse,
  BusinessCostResponse,
  BusinessOverviewResponse,
  BusinessResponse,
  SaveBusinessCostRequest,
  SaveBusinessRequest,
} from "@flump/api-contract";
import { businessRefusedLine } from "@flump/copy/business";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data } from "react-router";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, REFUSED_STATUS } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { BUSINESS_INTENTS } from "./business";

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
        await backendFetch("/business", {
          accessToken,
          schema: BusinessResponse,
          method: "PUT",
          body: payloadOf(SaveBusinessRequest),
          ifMatch,
        });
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
      default: {
        intent satisfies undefined;
        throw new Error(`Unsupported Business intent: ${String(sent)}`);
      }
    }
    return { success: true as const };
  } catch (error) {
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
