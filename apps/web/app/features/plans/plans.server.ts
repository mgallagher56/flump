import {
  AccountGoalListResponse,
  PlanListResponse,
  PlanRemovedResponse,
  PlanResponse,
  SavePlanRequest,
} from "@flump/api-contract";
import { nextYearsFacts, PLAN_TRIES } from "@flump/finance-engine/plans";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { data } from "react-router";
import { readEntitlements } from "~/features/plus/plus.server";
import { isPlusRefusal } from "~/features/plus/plusPrompt";
import { londonDate } from "~/features/snapshot/snapshotModel";
import { backendFetch, loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { BackendError } from "~/services/backend-error";
import { ifMatchFromForm } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";
import { londonNoon, planBasisFrom } from "./planBasis";
import type { PlanRows } from "./planBasis";
import { planChangesOf } from "./planDrafts";
import {
  NEW_PLAN,
  PLAN_CHANGE_PARAM,
  PLAN_INTENTS,
  PLAN_PARAM,
  startsNextYear,
  TRY_PARAM,
} from "./plans";
import type { PlanUseRequest } from "./plans";

async function tokenOf(args: LoaderFunctionArgs | ActionFunctionArgs): Promise<string> {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  return requireAccessToken({ accessToken });
}

async function plansOf(args: LoaderFunctionArgs) {
  const accessToken = await tokenOf(args);
  const { plans } = await backendFetch("/plans", {
    schema: PlanListResponse,
    accessToken,
    signal: args.request.signal,
    method: "GET",
  }).catch(throwRouteError);
  return plans;
}

async function goalsOrNull(args: LoaderFunctionArgs) {
  const accessToken = await tokenOf(args);
  const answer = await backendFetch("/account-goals", {
    schema: AccountGoalListResponse,
    accessToken,
    signal: args.request.signal,
  }).catch((): null => null);
  return answer?.goals ?? null;
}

const rowsOf = ({
  accounts,
  accountDetails,
  budgetEntries,
  userProfile,
}: Omit<PlanRows, "today">): PlanRows => ({
  accounts,
  accountDetails,
  budgetEntries,
  userProfile,
  today: londonDate(),
});

export async function loadPlans(args: LoaderFunctionArgs) {
  const [snapshot, plans] = await Promise.all([
    loadWorkspaceSnapshot(args, { includeBudget: true }),
    plansOf(args),
  ]);
  return { plans, rows: rowsOf(snapshot) };
}

export async function loadPlanList(args: LoaderFunctionArgs) {
  const [{ plans, rows }, goals, hasPlus] = await Promise.all([
    loadPlans(args),
    goalsOrNull(args),
    hasPlusFor(args),
  ]);
  return {
    plans,
    rows,
    hasPlus,
    goalsFailed: goals === null,
    nextYears: nextYearsFacts({
      now: londonNoon(rows.today),
      lines: planBasisFrom(rows).facts.lines,
      accounts: rows.accounts,
      details: rows.accountDetails,
      goals: goals ?? [],
    }),
  };
}

export async function loadPlan(args: LoaderFunctionArgs) {
  const asked = args.url.searchParams.get(TRY_PARAM);
  const tryOption =
    args.params.plan === NEW_PLAN ? (PLAN_TRIES.find((option) => option === asked) ?? null) : null;
  const [{ plans, rows }, hasPlus] = await Promise.all([
    loadPlans(args),
    tryOption !== null && hasPlusFor(args),
  ]);
  const plan = plans.find(({ id }) => id === args.params.plan) ?? null;
  if (!plan && args.params.plan !== NEW_PLAN) {
    throwRouteError(new BackendError("not-found", "/plans", 404));
  }
  const asksNextYear = args.params.plan === NEW_PLAN && startsNextYear(args.url.searchParams);
  return { plan, planCount: plans.length, rows, tryOption, asksNextYear, hasPlus };
}

async function hasPlusFor(args: LoaderFunctionArgs): Promise<boolean> {
  try {
    return (await readEntitlements(await tokenOf(args), args.request.signal)).plus;
  } catch {
    return true;
  }
}

export async function loadPlanUse(args: LoaderFunctionArgs): Promise<PlanUseRequest | null> {
  const planId = args.url.searchParams.get(PLAN_PARAM);
  const changeId = args.url.searchParams.get(PLAN_CHANGE_PARAM);
  if (planId === null || changeId === null) {
    return null;
  }
  try {
    const plan = (await plansOf(args)).find(({ id }) => id === planId);
    const change = plan && planChangesOf(plan).find(({ id }) => id === changeId);
    return { planId, changeId, change: change ?? null, failed: false };
  } catch {
    return { planId, changeId, change: null, failed: true };
  }
}

export async function plansAction(args: ActionFunctionArgs) {
  const accessToken = await tokenOf(args);
  const formData = await args.request.formData();
  const sent = formData.get("intent");
  const intent = PLAN_INTENTS.find((known) => known === sent);
  const id = encodeURIComponent(String(formData.get("id") ?? ""));

  try {
    switch (intent) {
      case "create-plan": {
        const { plan } = await backendFetch("/plans", {
          accessToken,
          schema: PlanResponse,
          method: "POST",
          body: SavePlanRequest.parse(JSON.parse(String(formData.get("payload")))),
          idempotencyKey: String(formData.get("key")),
        });
        return { success: true as const, plan };
      }
      case "save-plan": {
        const { plan } = await backendFetch(`/plans/${id}`, {
          accessToken,
          schema: PlanResponse,
          method: "PUT",
          body: SavePlanRequest.parse(JSON.parse(String(formData.get("payload")))),
          ifMatch: ifMatchFromForm(formData),
        });
        return { success: true as const, plan };
      }
      case "delete-plan": {
        await backendFetch(`/plans/${id}`, {
          accessToken,
          schema: PlanRemovedResponse,
          method: "DELETE",
        });
        return { success: true as const };
      }
      default: {
        intent satisfies undefined;
        throw new Error(`Unsupported plan intent: ${String(sent)}`);
      }
    }
  } catch (error) {
    if (isPlusRefusal(error)) {
      return data({ success: false as const, atLimit: true as const }, { status: 403 });
    }
    return actionErrorResponse(error);
  }
}
