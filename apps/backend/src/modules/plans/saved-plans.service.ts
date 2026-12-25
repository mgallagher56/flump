import { SAVED_PLANS_MAX } from "@flump/api-contract";
import type {
  PlanDto,
  PlanListResponse,
  PlanRemovedResponse,
  PlanResponse,
  SavePlanRequest,
} from "@flump/api-contract";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { PlanService } from "../../billing/plan.service";
import { assertVersion, versionAfter } from "../../contract/etag";
import { SavedPlan } from "../../entities/saved-plan.entity";
import { lockPlan, planChangesOf, planChangesText } from "./plan-writes";

const notFound = () => new NotFoundException({ code: "not_found", message: "Plan not found." });

const planDto = (row: SavedPlan): PlanDto => ({
  id: row.id,
  name: row.name,
  changes: planChangesOf(row),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

@Injectable()
export class SavedPlansService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(PlanService)
    private readonly planService: Pick<PlanService, "assertSavedPlansWithinLimit">,
  ) {}

  async list(userId: string): Promise<PlanListResponse> {
    const rows = await this.dataSource
      .getRepository(SavedPlan)
      .find({ where: { userId }, order: { updatedAt: "DESC", id: "ASC" } });
    return { plans: rows.map(planDto) };
  }

  create(userId: string, { name, changes }: SavePlanRequest): Promise<PlanResponse> {
    return this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(SavedPlan);
      const held = await lockAndCountPlans(em, userId);
      await this.planService.assertSavedPlansWithinLimit(userId, held + 1, em);
      if (held >= SAVED_PLANS_MAX) {
        throw new ConflictException({
          code: "conflict",
          message: `You can have up to ${SAVED_PLANS_MAX} saved plans.`,
        });
      }
      const now = new Date();
      const row = await repo.save(
        repo.create({
          userId,
          name,
          changes: planChangesText(changes),
          createdAt: now,
          updatedAt: now,
        }),
      );
      return { plan: planDto(row) };
    });
  }

  update(
    userId: string,
    id: string,
    { name, changes }: SavePlanRequest,
    expected: Date | undefined,
  ): Promise<PlanResponse> {
    return this.dataSource.transaction(async (em) => {
      const held = await lockAndCountPlans(em, userId);
      const row = await lockPlan(em, userId, id);
      if (!row) {
        throw notFound();
      }
      await this.planService.assertSavedPlansWithinLimit(userId, held, em);
      assertVersion(row.updatedAt, expected);
      row.name = name;
      row.changes = planChangesText(changes);
      row.updatedAt = versionAfter(row.updatedAt);
      await em.getRepository(SavedPlan).save(row);
      return { plan: planDto(row) };
    });
  }

  async delete(userId: string, id: string): Promise<PlanRemovedResponse> {
    const { affected } = await this.dataSource.getRepository(SavedPlan).delete({ id, userId });
    if (!affected) {
      throw notFound();
    }
    return { id };
  }
}

async function lockAndCountPlans(em: EntityManager, userId: string): Promise<number> {
  await em.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`saved_plans:${userId}`]);
  return em.getRepository(SavedPlan).count({ where: { userId } });
}
