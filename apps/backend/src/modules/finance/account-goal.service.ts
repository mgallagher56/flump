import { MAX_GOALS_PER_ACCOUNT, MAX_GOALS_PER_USER } from "@flump/api-contract";
import type { AccountGoalDto, AccountGoalRequest } from "@flump/api-contract";
import { canAccountTakeNewGoal } from "@flump/finance-engine";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Repository } from "typeorm";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { writeName } from "../../security/name-cipher";

export function toPublicGoal(row: AccountGoal): AccountGoalDto {
  return {
    id: row.id,
    accountId: row.accountId,
    targetAmount:
      row.targetAmount !== null && row.targetAmount !== undefined ? Number(row.targetAmount) : null,
    targetDate: row.targetDate ?? null,
    label: row.label ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

/** Oldest first, id as the tiebreak, so a list reads in the order the goals were set. */
const GOAL_ORDER = { createdAt: "ASC", id: "ASC" } as const;

/** What the service uses of the goal repository. */
type AccountGoalRepo = Pick<Repository<AccountGoal>, "delete" | "find" | "findOne" | "manager">;

/** The accounts the service reads, to check the goal's account is the user's. */
type GoalAccountReads = Pick<Repository<Account>, "findOne">;

/** An empty label is no label. */
const labelOrNull = (label: string | null | undefined): string | null => (label ? label : null);

function hasAnyField(fields: {
  targetAmount: number | null;
  targetDate: string | null;
  label: string | null;
}): boolean {
  return fields.targetAmount !== null || fields.targetDate !== null || fields.label !== null;
}

const emptyGoal = (): BadRequestException =>
  new BadRequestException({
    code: "goal_empty",
    message: "Enter an amount, a date or what the goal is for.",
  });

@Injectable()
export class AccountGoalService {
  constructor(
    @InjectRepository(Account)
    private readonly accountRepository: GoalAccountReads,
    @InjectRepository(AccountGoal)
    private readonly goalRepository: AccountGoalRepo,
  ) {}

  /** Every goal of the user's, across their accounts (`GET /account-goals`). */
  async listGoals(userId: string): Promise<{ goals: Array<AccountGoalDto> }> {
    const rows = await this.goalRepository.find({ where: { userId }, order: GOAL_ORDER });
    return { goals: rows.map(toPublicGoal) };
  }

  /** One account's goals (`GET /accounts/:id/goals`); another user's account is a 404. */
  async listAccountGoals(
    userId: string,
    accountId: string,
  ): Promise<{ goals: Array<AccountGoalDto> }> {
    const account = await this.accountRepository.findOne({
      where: { id: accountId, userId },
      select: { id: true },
    });
    if (!account) {
      throw new NotFoundException("Account not found");
    }
    const rows = await this.goalRepository.find({
      where: { accountId, userId },
      order: GOAL_ORDER,
    });
    return { goals: rows.map(toPublicGoal) };
  }

  /**
   * Adds a goal to one of the user's savings or investment accounts (owner, 10 Dec 2026: other
   * account types no longer take new goals; ones saved before stay and can be changed). A
   * transaction lock keyed on the user, then the account row lock, mean two creates at once (on
   * the same account or on two of the user's accounts) cannot both slip under a cap.
   */
  async createGoal(
    userId: string,
    accountId: string,
    input: AccountGoalRequest,
  ): Promise<{ goal: AccountGoalDto; updatedAt: Date }> {
    const fields = {
      targetAmount: input.targetAmount ?? null,
      targetDate: input.targetDate ?? null,
      label: labelOrNull(input.label),
    };
    if (!hasAnyField(fields)) {
      throw emptyGoal();
    }
    return this.goalRepository.manager.transaction(async (em) => {
      const accountRepo = em.getRepository(Account);
      const goalRepo = em.getRepository(AccountGoal);

      // Serialises this user's goal creates for the per-user cap; released at commit.
      await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`account_goals:${userId}`]);
      const account = await accountRepo.findOne({
        where: { id: accountId, userId },
        select: { id: true, type: true },
        lock: { mode: "pessimistic_write" },
      });
      if (!account) {
        throw new NotFoundException("Account not found");
      }
      if (!canAccountTakeNewGoal(account.type)) {
        throw new BadRequestException({
          code: "goal_account_type",
          message: "Goals can be set on savings and investment accounts.",
        });
      }

      const onAccount = await goalRepo.count({ where: { accountId, userId } });
      if (onAccount >= MAX_GOALS_PER_ACCOUNT) {
        throw new ConflictException({
          code: "goal_limit_reached",
          message: `An account can hold up to ${MAX_GOALS_PER_ACCOUNT} goals.`,
        });
      }
      const onUser = await goalRepo.count({ where: { userId } });
      if (onUser >= MAX_GOALS_PER_USER) {
        throw new ConflictException({
          code: "goal_limit_reached",
          message: `You can have up to ${MAX_GOALS_PER_USER} goals.`,
        });
      }

      // The name subscriber encrypts the label on insert, under the id it gives the new row.
      const saved = await goalRepo.save(goalRepo.create({ userId, accountId, ...fields }));
      return { goal: toPublicGoal(saved), updatedAt: saved.updatedAt };
    });
  }

  /**
   * Changes one of the user's goals (`PATCH /account-goals/:id`): a field left out keeps its
   * value, and a goal is never left with nothing set. With If-Match, a stale version is a 412.
   */
  async updateGoal(
    userId: string,
    goalId: string,
    input: AccountGoalRequest,
    expectedVersion?: Date,
  ): Promise<{ goal: AccountGoalDto; updatedAt: Date }> {
    return this.goalRepository.manager.transaction(async (em) => {
      const goalRepo = em.getRepository(AccountGoal);
      const existing = await goalRepo.findOne({
        where: { id: goalId, userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!existing) {
        throw new NotFoundException("Goal not found");
      }
      if (expectedVersion) {
        const claim = await claimVersion(
          goalRepo,
          { id: goalId, user_id: userId },
          expectedVersion,
        );
        if (claim !== "updated") {
          throw preconditionFailed();
        }
      }
      const next = {
        targetAmount:
          input.targetAmount !== undefined ? (input.targetAmount ?? null) : existing.targetAmount,
        targetDate:
          input.targetDate !== undefined ? (input.targetDate ?? null) : existing.targetDate,
        label: input.label !== undefined ? labelOrNull(input.label) : existing.label,
      };
      if (!hasAnyField(next)) {
        throw emptyGoal();
      }

      // E36 H4: raw SQL, so the label is encrypted here under the goal's own id. The subscriber
      // refuses a values-only update of the label, since it carries no id to check the AAD.
      await em.query(
        `UPDATE "account_goals" SET "target_amount" = $1, "target_date" = $2, "label" = $3,
           "updated_at" = now() WHERE "id" = $4 AND "user_id" = $5`,
        [
          next.targetAmount,
          next.targetDate,
          writeName("account_goals", "label", existing.id, next.label),
          existing.id,
          userId,
        ],
      );
      const reloaded = await goalRepo.findOne({ where: { id: existing.id, userId } });
      const saved = reloaded ?? existing;
      return { goal: toPublicGoal(saved), updatedAt: saved.updatedAt };
    });
  }

  /** Removes one of the user's goals; another user's goal deletes nothing and is a 404. */
  async deleteGoal(userId: string, goalId: string): Promise<{ deleted: boolean }> {
    const result = await this.goalRepository.delete({ id: goalId, userId });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException("Goal not found");
    }
    return { deleted: true };
  }
}
