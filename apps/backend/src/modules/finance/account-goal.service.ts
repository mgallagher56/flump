import type { AccountGoalDto, AccountGoalRequest } from "@flump/api-contract";
import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Repository } from "typeorm";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import {
  createGoalIn,
  deleteGoalIn,
  newGoalFields,
  toPublicGoal,
  updateGoalIn,
} from "./goal-writes";

/** Oldest first, id as the tiebreak, so a list reads in the order the goals were set. */
const GOAL_ORDER = { createdAt: "ASC", id: "ASC" } as const;

/** What the service uses of the goal repository. */
type AccountGoalRepo = Pick<Repository<AccountGoal>, "find" | "findOne" | "manager">;

/** The accounts the service reads, to check the goal's account is the user's. */
type GoalAccountReads = Pick<Repository<Account>, "findOne">;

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
    // Refused before a transaction opens; createGoalIn checks it again.
    newGoalFields(input);
    return this.goalRepository.manager.transaction(async (em) => {
      const saved = await createGoalIn(em, userId, accountId, input);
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
      const saved = await updateGoalIn(em, userId, goalId, input, expectedVersion);
      return { goal: toPublicGoal(saved), updatedAt: saved.updatedAt };
    });
  }

  /**
   * Removes one of the user's goals; another user's goal deletes nothing and is a 404. The same
   * write as a change set's delete (`deleteGoalIn`), in its own transaction.
   */
  async deleteGoal(userId: string, goalId: string): Promise<{ deleted: boolean }> {
    await this.goalRepository.manager.transaction((em) => deleteGoalIn(em, userId, goalId));
    return { deleted: true };
  }
}
