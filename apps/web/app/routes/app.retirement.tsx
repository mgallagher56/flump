import {
  RetirementPlanResponse,
  UpdateHouseholdRetirementTargetRequest,
  UpdateHouseholdRetirementTargetResponse,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import { HOUSEHOLD_RETIREMENT } from "@flump/copy/household";
import {
  isRetirementSelfEmployed,
  retirementArgsFromRows,
  retirementPlanVersion,
  retirementSaveMessages,
  retirementWorkplaceSalaryNotSet,
} from "@flump/finance-engine/retirement";
import { useMemo } from "react";
import type { ReactElement } from "react";
import { useFetcher, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "react-router";
import { HOUSEHOLD_INTENT } from "~/features/household/household";
import { loadHouseholdRetirement } from "~/features/household/household.server";
import { RetirementPlanner } from "~/features/retirement/components/RetirementPlanner/RetirementPlanner";
import { backendFetch, loadWorkspaceSnapshot } from "~/services/backend-client.server";
import { ifMatchFromForm, revalidateOnConflict, VERSION_FIELD } from "~/services/conflict";
import { actionErrorResponse, throwRouteError } from "~/services/route-error.server";
import { getAuthSession, requireAccessToken } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Your retirement | Flump" }];

export const shouldRevalidate = revalidateOnConflict;

export const loader = async (args: LoaderFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });

  const [snapshot, planRes, householdRetirement] = await Promise.all([
    loadWorkspaceSnapshot(args, { includeBudget: true }),
    backendFetch("/retirement-plan", {
      schema: RetirementPlanResponse,
      accessToken: token,
      method: "GET",
    }).catch(throwRouteError),
    loadHouseholdRetirement(token, args.request.signal),
  ]);

  const plan = planRes.plan;
  const etag = retirementPlanVersion(plan.updatedAt);

  return {
    userProfile: snapshot.userProfile ?? null,
    accounts: snapshot.accounts ?? [],
    accountDetails: snapshot.accountDetails ?? [],
    budgetEntries: snapshot.budgetEntries ?? [],
    retirementPlan: plan,
    etag,
    householdRetirement,
  };
};

export const action = async (args: ActionFunctionArgs) => {
  const { accessToken } = await getAuthSession(args, { ensureSignedIn: true });
  const token = requireAccessToken({ accessToken });
  const formData = await args.request.formData();

  if (formData.get("intent") === HOUSEHOLD_INTENT.retirementTarget) {
    try {
      const raw = formData.get("yearlyGbp");
      const trimmed = typeof raw === "string" ? raw.trim() : "";
      const parsed = UpdateHouseholdRetirementTargetRequest.parse({
        yearlyGbp: trimmed === "" ? null : Number(trimmed),
      });
      const saved = await backendFetch("/household/retirement-target", {
        accessToken: token,
        method: "POST",
        body: parsed,
        idempotencyKey: false,
        schema: UpdateHouseholdRetirementTargetResponse,
      });
      return {
        ok: true as const,
        intent: HOUSEHOLD_INTENT.retirementTarget,
        yearlyGbp: saved.yearlyGbp,
      };
    } catch (error) {
      return actionErrorResponse(error);
    }
  }

  try {
    const rawPayload = formData.get("payload");
    const parsed = UpsertRetirementPlanRequest.parse(
      typeof rawPayload === "string" ? JSON.parse(rawPayload) : {},
    );
    const result = await backendFetch("/retirement-plan", {
      schema: RetirementPlanResponse,
      accessToken: token,
      method: "PUT",
      body: parsed,
      ifMatch: ifMatchFromForm(formData),
    });
    return { ok: true as const, plan: result.plan };
  } catch (error) {
    return actionErrorResponse(error);
  }
};

export default function RetirementRoute(): ReactElement {
  const loaderData = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const householdTargetFetcher = useFetcher<typeof action>();

  const planArgs = useMemo(
    () =>
      retirementArgsFromRows(
        {
          userProfile: loaderData.userProfile,
          accounts: loaderData.accounts ?? [],
          budgetEntries: loaderData.budgetEntries ?? [],
          retirementPlan: loaderData.retirementPlan,
        },
        new Date(),
      ),
    [loaderData],
  );

  const handleSavePlan = (payload: UpsertRetirementPlanRequest) => {
    const fd = new FormData();
    fd.set("payload", JSON.stringify(payload));
    if (loaderData.retirementPlan.updatedAt) {
      fd.set(VERSION_FIELD, loaderData.retirementPlan.updatedAt);
    }
    void fetcher.submit(fd, { method: "post" });
  };

  const handleSaveHouseholdTarget = (yearlyGbp: number | null) => {
    const fd = new FormData();
    fd.set("intent", HOUSEHOLD_INTENT.retirementTarget);
    fd.set("yearlyGbp", yearlyGbp === null ? "" : String(yearlyGbp));
    void householdTargetFetcher.submit(fd, { method: "post" });
  };

  const { saveError, saveSuccess } = retirementSaveMessages(fetcher.state === "idle", fetcher.data);
  const householdTargetData =
    householdTargetFetcher.state === "idle" ? householdTargetFetcher.data : undefined;
  const householdTargetSaveError =
    householdTargetData && "error" in householdTargetData ? householdTargetData.error : null;
  const householdTargetSaveSuccess =
    householdTargetData &&
    "intent" in householdTargetData &&
    householdTargetData.intent === HOUSEHOLD_INTENT.retirementTarget
      ? householdTargetData.yearlyGbp === null
        ? HOUSEHOLD_RETIREMENT.targetCleared
        : HOUSEHOLD_RETIREMENT.targetSaved
      : null;

  return (
    <RetirementPlanner
      // Remount with the new saved values after a save.
      key={loaderData.etag ?? "unsaved"}
      planArgs={planArgs}
      accountDetails={loaderData.accountDetails ?? []}
      etag={loaderData.etag}
      isSaving={fetcher.state !== "idle"}
      saveError={saveError}
      saveSuccess={saveSuccess}
      onSavePlan={handleSavePlan}
      workplaceSalaryNotSet={retirementWorkplaceSalaryNotSet(loaderData.userProfile)}
      isSelfEmployed={isRetirementSelfEmployed(loaderData.userProfile)}
      householdRetirement={loaderData.householdRetirement}
      isSavingHouseholdTarget={householdTargetFetcher.state !== "idle"}
      householdTargetSaveError={householdTargetSaveError}
      householdTargetSaveSuccess={householdTargetSaveSuccess}
      onSaveHouseholdTarget={handleSaveHouseholdTarget}
    />
  );
}
