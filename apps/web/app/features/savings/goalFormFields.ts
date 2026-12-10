import type { AccountGoalDto } from "@flump/api-contract";
import { versionField } from "~/services/conflict";

/** A goal's fields as the goal forms post them; an empty string clears a field. */
export type GoalFormFields = {
  label: string;
  targetAmount: string;
  targetDate: string;
};

interface GoalFieldValues {
  label: string | null;
  targetAmount: number | null;
  targetDate: string | null;
}

/** The fields a goal form posts, for `fetcher.submit`. */
function goalFormFields(values: GoalFieldValues): GoalFormFields {
  return {
    label: values.label ?? "",
    targetAmount: values.targetAmount === null ? "" : String(values.targetAmount),
    targetDate: values.targetDate ?? "",
  };
}

/** A new goal on `accountId`. */
export function goalCreateFields(
  values: GoalFieldValues & { accountId: string },
): GoalFormFields & { intent: "create-goal"; accountId: string } {
  return { intent: "create-goal", accountId: values.accountId, ...goalFormFields(values) };
}

/** A change to a saved goal: its id, the version it was read at and its new fields. */
export function goalChangeFields(
  goal: AccountGoalDto,
  values: GoalFieldValues,
): GoalFormFields & { intent: "update-goal"; goalId: string; version?: string } {
  return {
    intent: "update-goal",
    goalId: goal.id,
    ...versionField(goal),
    ...goalFormFields(values),
  };
}

/** The fields with a value, as `fetcher.submit` takes them. */
export function definedFields(fields: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fields).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}
