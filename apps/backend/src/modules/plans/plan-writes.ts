import { PlanChange } from "@flump/api-contract";
import type { PlanDto } from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { RowShapeError } from "../../common/parse-rows";
import { versionAfter } from "../../contract/etag";
import { SavedPlan } from "../../entities/saved-plan.entity";

const StoredChanges = z.array(PlanChange);

function changesIn(text: string): PlanDto["changes"] | undefined {
  try {
    return StoredChanges.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

export function planChangesOf(row: Pick<SavedPlan, "changes">): PlanDto["changes"] {
  const changes = changesIn(row.changes);
  if (!changes) {
    throw new RowShapeError("plans", ["changes"]);
  }
  return changes;
}

export const planChangesText = (changes: PlanDto["changes"]): string => JSON.stringify(changes);

export const lockPlan = (
  em: EntityManager,
  userId: string,
  id: string,
): Promise<SavedPlan | null> =>
  em
    .getRepository(SavedPlan)
    .findOne({ where: { id, userId }, lock: { mode: "pessimistic_write" } });

export async function takeChangeOutOfPlanIn(
  em: EntityManager,
  userId: string,
  { planId, changeId }: { planId: string; changeId: string },
): Promise<void> {
  const plan = await lockPlan(em, userId, planId);
  const changes = plan ? planChangesOf(plan) : [];
  const left = changes.filter(({ id }) => id !== changeId);
  if (!plan || left.length === changes.length) {
    throw new ConflictException({
      code: "conflict",
      message: "This change is no longer in the plan.",
    });
  }
  plan.changes = planChangesText(left);
  plan.updatedAt = versionAfter(plan.updatedAt);
  await em.getRepository(SavedPlan).save(plan);
}
