import {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  LeaveSplitGroupRequest,
  LeaveSplitGroupResponse,
  SplitActivityResponse,
  SplitCostResponse,
  SplitGroupListResponse,
  SplitGroupResponse,
  SplitLinkResponse,
  SplitPaymentResponse,
  SplitPersonRequest,
  SplitPersonResponse,
  SplitRemovedResponse,
  UpdateSplitCostRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
} from "@flump/api-contract";
import { splitRefusedLine } from "@flump/copy/splitCosts";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data, redirect } from "react-router";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm, REFUSED_STATUS } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { SPLIT_COSTS_INTENTS, SPLIT_COSTS_ROUTE } from "./splitCosts";

async function tokenOf(args: LoaderFunctionArgs | ActionFunctionArgs): Promise<string> {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  return requireAccessToken({ accessToken });
}

/** `/app/split-costs`: the person's groups. */
export async function loadSplitGroups(args: LoaderFunctionArgs) {
  const accessToken = await tokenOf(args);
  return backendFetch("/split-groups", {
    schema: SplitGroupListResponse,
    accessToken,
    signal: args.request.signal,
    method: "GET",
  }).catch(throwRouteError);
}

/** `/app/split-costs/:group`: one group and what has changed in it. */
export async function loadSplitGroup(args: LoaderFunctionArgs) {
  const accessToken = await tokenOf(args);
  const id = encodeURIComponent(args.params.group ?? "");
  const { signal } = args.request;
  const [group, { activity }, { link }] = await Promise.all([
    backendFetch(`/split-groups/${id}`, {
      schema: SplitGroupResponse,
      accessToken,
      signal,
      method: "GET",
    }),
    backendFetch(`/split-groups/${id}/activity`, {
      schema: SplitActivityResponse,
      accessToken,
      signal,
      method: "GET",
    }),
    backendFetch(`/split-groups/${id}/link`, {
      schema: SplitLinkResponse,
      accessToken,
      signal,
      method: "GET",
    }),
  ]).catch(throwRouteError);
  // New costs and payments start on today, on the London clock.
  return { group, activity, link, today: londonDate() };
}

/** The form's JSON `payload`, checked by the request schema of its route. */
function payloadOf<T>(formData: FormData, schema: { parse: (input: unknown) => T }): T {
  return schema.parse(JSON.parse(String(formData.get("payload"))));
}

export async function splitCostsAction(args: ActionFunctionArgs) {
  const accessToken = await tokenOf(args);
  const formData = await args.request.formData();
  const sent = formData.get("intent");
  const intent = SPLIT_COSTS_INTENTS.find((known) => known === sent);
  const group = encodeURIComponent(args.params.group ?? "");
  const id = encodeURIComponent(String(formData.get("id") ?? ""));
  const ifMatch = ifMatchFromForm(formData);

  try {
    switch (intent) {
      case "create-group": {
        const body = payloadOf(formData, CreateSplitGroupRequest);
        await backendFetch("/split-groups", {
          accessToken,
          schema: SplitGroupResponse,
          method: "POST",
          body,
        });
        return redirect(`${SPLIT_COSTS_ROUTE}/${body.id}`);
      }
      case "update-group": {
        const body = payloadOf(formData, UpdateSplitGroupRequest);
        await backendFetch(`/split-groups/${group}`, {
          accessToken,
          schema: SplitGroupResponse,
          method: "PATCH",
          body,
          ifMatch,
        });
        break;
      }
      case "leave-group": {
        const body = payloadOf(formData, LeaveSplitGroupRequest);
        await backendFetch(`/split-groups/${group}/leave`, {
          accessToken,
          schema: LeaveSplitGroupResponse,
          method: "POST",
          body,
        });
        return redirect(SPLIT_COSTS_ROUTE);
      }
      case "add-person": {
        const body = payloadOf(formData, SplitPersonRequest);
        await backendFetch(`/split-groups/${group}/people`, {
          accessToken,
          schema: SplitPersonResponse,
          method: "POST",
          body,
        });
        break;
      }
      case "update-person": {
        const body = payloadOf(formData, UpdateSplitPersonRequest);
        await backendFetch(`/split-groups/${group}/people/${id}`, {
          accessToken,
          schema: SplitPersonResponse,
          method: "PATCH",
          body,
          ifMatch,
        });
        break;
      }
      case "remove-person": {
        await backendFetch(`/split-groups/${group}/people/${id}`, {
          accessToken,
          schema: SplitRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "add-cost": {
        const body = payloadOf(formData, AddSplitCostRequest);
        await backendFetch(`/split-groups/${group}/costs`, {
          accessToken,
          schema: SplitCostResponse,
          method: "POST",
          body,
        });
        break;
      }
      case "update-cost": {
        const body = payloadOf(formData, UpdateSplitCostRequest);
        await backendFetch(`/split-groups/${group}/costs/${id}`, {
          accessToken,
          schema: SplitCostResponse,
          method: "PATCH",
          body,
          ifMatch,
        });
        break;
      }
      case "delete-cost": {
        await backendFetch(`/split-groups/${group}/costs/${id}`, {
          accessToken,
          schema: SplitRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "restore-cost": {
        await backendFetch(`/split-groups/${group}/costs/${id}/restore`, {
          accessToken,
          schema: SplitCostResponse,
          method: "POST",
          body: {},
        });
        break;
      }
      case "add-payment": {
        const body = payloadOf(formData, AddSplitPaymentRequest);
        await backendFetch(`/split-groups/${group}/payments`, {
          accessToken,
          schema: SplitPaymentResponse,
          method: "POST",
          body,
        });
        break;
      }
      case "delete-payment": {
        await backendFetch(`/split-groups/${group}/payments/${id}`, {
          accessToken,
          schema: SplitRemovedResponse,
          method: "DELETE",
        });
        break;
      }
      case "turn-on-link": {
        await backendFetch(`/split-groups/${group}/link`, {
          accessToken,
          schema: SplitLinkResponse,
          method: "POST",
          body: {},
        });
        break;
      }
      case "turn-off-link": {
        await backendFetch(`/split-groups/${group}/link`, {
          accessToken,
          schema: SplitLinkResponse,
          method: "DELETE",
        });
        break;
      }
      case "end-access": {
        await backendFetch(`/split-groups/${group}/people/${id}/access`, {
          accessToken,
          schema: SplitPersonResponse,
          method: "DELETE",
          ifMatch,
        });
        break;
      }
      default: {
        intent satisfies undefined;
        throw new Error(`Unsupported Split costs intent: ${String(sent)}`);
      }
    }
    return { success: true as const };
  } catch (error) {
    if (error instanceof BackendError && REFUSED_STATUS.has(error.status ?? 0)) {
      return data(
        {
          success: false as const,
          error: splitRefusedLine(intent, error.status),
          keyUsed: intent === "add-cost" && error.status === 409,
        },
        { status: error.status },
      );
    }
    // The forms check first, so this is a value one of them let through. Keep the form open.
    if (error instanceof Error && error.name === "ZodError") {
      return data(
        { success: false as const, error: splitRefusedLine(intent, 400) },
        { status: 400 },
      );
    }
    return actionErrorResponse(error);
  }
}
