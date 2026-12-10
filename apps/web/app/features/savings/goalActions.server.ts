import { AccountGoalResponse, DeleteAccountGoalResponse } from "@flump/api-contract";
import { backendFetch } from "~/services/backend-client.server";
import { ifMatchFromForm } from "~/services/conflict";

/** The form intents the goal forms post, on the Savings page and the account page. */
const GOAL_INTENTS = ["create-goal", "update-goal", "delete-goal"] as const;
export type GoalIntent = (typeof GOAL_INTENTS)[number];

export const isGoalIntent = (intent: unknown): intent is GoalIntent =>
  (GOAL_INTENTS as ReadonlyArray<unknown>).includes(intent);

const text = (value: FormDataEntryValue | null): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/** The goal's fields from the form: an empty field is null, so a change can clear it. */
function goalBodyFromForm(formData: FormData) {
  const amount = text(formData.get("targetAmount"));
  return {
    targetAmount: amount === null ? null : Number(amount),
    targetDate: text(formData.get("targetDate")),
    label: text(formData.get("label")),
  };
}

/**
 * Runs a goal form's intent against the backend: a new goal on `accountId`, or a change or
 * removal of `goalId` (a change sends the version it read, so a stale one is a 412).
 */
export async function runGoalIntent(
  intent: GoalIntent,
  formData: FormData,
  accessToken: string,
): Promise<void> {
  if (intent === "create-goal") {
    const accountId = encodeURIComponent(String(formData.get("accountId") ?? ""));
    await backendFetch(`/accounts/${accountId}/goals`, {
      accessToken,
      method: "POST",
      schema: AccountGoalResponse,
      body: goalBodyFromForm(formData),
    });
    return;
  }
  const goalId = encodeURIComponent(String(formData.get("goalId") ?? ""));
  if (intent === "update-goal") {
    await backendFetch(`/account-goals/${goalId}`, {
      accessToken,
      method: "PATCH",
      schema: AccountGoalResponse,
      ifMatch: ifMatchFromForm(formData),
      body: goalBodyFromForm(formData),
    });
    return;
  }
  await backendFetch(`/account-goals/${goalId}`, {
    accessToken,
    method: "DELETE",
    schema: DeleteAccountGoalResponse,
  });
}
