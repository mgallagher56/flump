import { MAX_GOALS_PER_ACCOUNT, MAX_GOALS_PER_USER } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import type { Repository } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { accountRow } from "../../testing/account-row";
import { fakeRepository } from "../../testing/fake-repository";
import { AccountGoalService } from "./account-goal.service";
import { toPublicGoal } from "./goal-writes";

const makeGoalRow = (overrides: Partial<AccountGoal> = {}): AccountGoal => ({
  id: "g-1",
  userId: "u-1",
  accountId: "a-1",
  targetAmount: 50,
  targetDate: "2027-06-01",
  label: "Holiday",
  createdAt: new Date("2026-11-01T10:00:00.000Z"),
  updatedAt: new Date("2026-11-02T10:00:00.000Z"),
  ...overrides,
});

/** The account repository holding the user's account a-1. */
const ownedAccount = () => fakeRepository([accountRow({ id: "a-1", userId: "u-1" })]);

/** The transaction manager surface the service's transactions use. */
type TxManager<A, G> = {
  getRepository: (entity: unknown) => A | G;
  query: (sql: string, params: Array<unknown>) => Promise<Array<never>>;
};

/** A goal repository whose transactions hand out `txAccountRepo` and `txGoalRepo`. */
function transactionalGoalRepo<A, G>(
  txAccountRepo: A,
  txGoalRepo: G,
  query = vi.fn(async (_sql: string, _params: Array<unknown>): Promise<Array<never>> => []),
) {
  const goalRepo = {
    manager: {
      transaction: vi.fn(async <R>(cb: (em: TxManager<A, G>) => Promise<R>): Promise<R> =>
        cb({
          getRepository: (e: unknown) => (e === Account ? txAccountRepo : txGoalRepo),
          query,
        }),
      ),
    },
  } as unknown as Repository<AccountGoal>;
  return { goalRepo, query };
}

/** A transaction holding one account of `type` with `onAccount` and `onUser` goals so far. */
function createSetup({
  type = "Saving",
  onAccount = 0,
  onUser = 0,
}: { type?: string; onAccount?: number; onUser?: number } = {}) {
  const txAccountRepo = { findOne: vi.fn().mockResolvedValue({ id: "a-1", type }) };
  const txGoalRepo = {
    count: vi.fn(async ({ where }: { where: Record<string, string> }) =>
      "accountId" in where ? onAccount : onUser,
    ),
    create: vi.fn((data: Partial<AccountGoal>) => data),
    save: vi.fn(async (data: Partial<AccountGoal>) => makeGoalRow({ ...data, id: "g-new" })),
  };
  const { goalRepo, query } = transactionalGoalRepo(txAccountRepo, txGoalRepo);
  return {
    service: new AccountGoalService(fakeRepository<Account>(), goalRepo),
    txAccountRepo,
    txGoalRepo,
    query,
  };
}

/** A transaction holding `existing` (or no goal), reloaded as `reloaded` after the write. */
function updateSetup(existing: AccountGoal | null, reloaded: AccountGoal | null = existing) {
  const txGoalRepo = {
    findOne: vi.fn().mockResolvedValueOnce(existing).mockResolvedValueOnce(reloaded),
    createQueryBuilder: vi.fn(),
  };
  const { goalRepo, query } = transactionalGoalRepo({}, txGoalRepo);
  return {
    service: new AccountGoalService(fakeRepository<Account>(), goalRepo),
    txGoalRepo,
    query,
  };
}

/** A transaction holding `existing` (or no goal of the user's). */
function deleteSetup(existing: AccountGoal | null) {
  const txGoalRepo = {
    findOne: vi.fn().mockResolvedValue(existing),
    delete: vi.fn().mockResolvedValue({ affected: existing ? 1 : 0 }),
  };
  const query = vi.fn(
    async (_sql: string, _params: Array<unknown>): Promise<Array<never>> =>
      // The stored label read (deleteGoalIn keeps it for an undo).
      [{ label: existing?.label ?? null }] as unknown as Array<never>,
  );
  const { goalRepo } = transactionalGoalRepo({}, txGoalRepo, query);
  return {
    service: new AccountGoalService(fakeRepository<Account>(), goalRepo),
    goalRepo,
    txGoalRepo,
  };
}

describe("AccountGoalService", () => {
  it("converts targetAmount 0 to 0 rather than null", () => {
    expect(toPublicGoal(makeGoalRow({ targetAmount: 0 })).targetAmount).toBe(0);
  });

  describe("listGoals", () => {
    it("reads only the user's goals, oldest first, as public goals", async () => {
      const goalRepo = {
        find: vi.fn().mockResolvedValue([makeGoalRow(), makeGoalRow({ id: "g-2", label: null })]),
      } as unknown as Repository<AccountGoal>;
      const service = new AccountGoalService(fakeRepository<Account>(), goalRepo);

      const result = await service.listGoals("u-1");
      expect(goalRepo.find).toHaveBeenCalledWith({
        where: { userId: "u-1" },
        order: { createdAt: "ASC", id: "ASC" },
      });
      expect(result.goals.map((g) => [g.id, g.label])).toEqual([
        ["g-1", "Holiday"],
        ["g-2", null],
      ]);
      expect(result.goals[0]).toEqual({
        id: "g-1",
        accountId: "a-1",
        targetAmount: 50,
        targetDate: "2027-06-01",
        label: "Holiday",
        createdAt: "2026-11-01T10:00:00.000Z",
        updatedAt: "2026-11-02T10:00:00.000Z",
      });
    });
  });

  describe("listAccountGoals", () => {
    it("is a 404 for another user's account and reads nothing", async () => {
      const goalRepo = { find: vi.fn() } as unknown as Repository<AccountGoal>;
      const service = new AccountGoalService(fakeRepository<Account>(), goalRepo);

      await expect(service.listAccountGoals("u-1", "a-missing")).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(goalRepo.find).not.toHaveBeenCalled();
    });

    it("reads one owned account's goals", async () => {
      const goalRepo = {
        find: vi.fn().mockResolvedValue([makeGoalRow()]),
      } as unknown as Repository<AccountGoal>;
      const service = new AccountGoalService(ownedAccount(), goalRepo);

      const result = await service.listAccountGoals("u-1", "a-1");
      expect(goalRepo.find).toHaveBeenCalledWith({
        where: { accountId: "a-1", userId: "u-1" },
        order: { createdAt: "ASC", id: "ASC" },
      });
      expect(result.goals).toHaveLength(1);
    });
  });

  describe("createGoal", () => {
    it("adds a goal to a savings account, under a lock on the user and the account", async () => {
      const { service, txAccountRepo, txGoalRepo, query } = createSetup();

      const result = await service.createGoal("u-1", "a-1", {
        targetAmount: 3000,
        label: "Holiday",
      });
      expect(query).toHaveBeenCalledWith("SELECT pg_advisory_xact_lock(hashtext($1))", [
        "account_goals:u-1",
      ]);
      expect(txAccountRepo.findOne).toHaveBeenCalledWith({
        where: { id: "a-1", userId: "u-1" },
        select: { id: true, type: true },
        lock: { mode: "pessimistic_write" },
      });
      expect(txGoalRepo.create).toHaveBeenCalledWith({
        userId: "u-1",
        accountId: "a-1",
        targetAmount: 3000,
        targetDate: null,
        label: "Holiday",
      });
      expect(result.goal).toMatchObject({ id: "g-new", targetAmount: 3000, label: "Holiday" });
    });

    it("adds one to an investment account and to an account that already holds goals", async () => {
      const { service, txGoalRepo } = createSetup({
        type: "Investment",
        onAccount: MAX_GOALS_PER_ACCOUNT - 1,
        onUser: MAX_GOALS_PER_USER - 1,
      });
      await service.createGoal("u-1", "a-1", { targetAmount: 10 });
      expect(txGoalRepo.save).toHaveBeenCalledOnce();
    });

    it("refuses a goal with nothing set, before opening a transaction", async () => {
      const { service, txAccountRepo } = createSetup();
      await expect(service.createGoal("u-1", "a-1", { label: "" })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(txAccountRepo.findOne).not.toHaveBeenCalled();
    });

    it("is a 404 for another user's account", async () => {
      const { service, txAccountRepo, txGoalRepo } = createSetup();
      txAccountRepo.findOne.mockResolvedValue(null);
      await expect(service.createGoal("u-1", "a-1", { targetAmount: 1 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(txGoalRepo.save).not.toHaveBeenCalled();
    });

    it("refuses a new goal on a current account, a pension or a debt", async () => {
      for (const type of ["Current", "Pension", "Credit Card"]) {
        const { service, txGoalRepo } = createSetup({ type });
        const error: unknown = await service
          .createGoal("u-1", "a-1", { targetAmount: 1 })
          .catch((error_: unknown) => error_);
        if (!(error instanceof BadRequestException)) {
          throw new Error(`${type}: expected a BadRequestException`);
        }
        expect(error.getResponse()).toMatchObject({ code: "goal_account_type" });
        expect(txGoalRepo.save).not.toHaveBeenCalled();
      }
    });

    it("refuses a goal past the per-account cap", async () => {
      const { service, txGoalRepo } = createSetup({ onAccount: MAX_GOALS_PER_ACCOUNT });
      await expect(service.createGoal("u-1", "a-1", { targetAmount: 1 })).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(txGoalRepo.save).not.toHaveBeenCalled();
    });

    it("refuses a goal past the per-user cap", async () => {
      const { service, txGoalRepo } = createSetup({ onUser: MAX_GOALS_PER_USER });
      await expect(service.createGoal("u-1", "a-1", { targetAmount: 1 })).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(txGoalRepo.count).toHaveBeenCalledWith({ where: { userId: "u-1" } });
      expect(txGoalRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("updateGoal", () => {
    it("is a 404 for another user's goal and writes nothing", async () => {
      const { service, query } = updateSetup(null);
      await expect(service.updateGoal("u-1", "g-x", { targetAmount: 1 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(query).not.toHaveBeenCalled();
    });

    it("keeps the fields left out and writes only the user's row", async () => {
      const { service, txGoalRepo, query } = updateSetup(
        makeGoalRow({ label: null }),
        makeGoalRow({ label: null, targetAmount: 900 }),
      );

      const result = await service.updateGoal("u-1", "g-1", { targetAmount: 900 });
      expect(txGoalRepo.findOne).toHaveBeenNthCalledWith(1, {
        where: { id: "g-1", userId: "u-1" },
        lock: { mode: "pessimistic_write" },
      });
      expect(query.mock.calls[0]?.[1]).toEqual([900, "2027-06-01", null, "g-1", "u-1"]);
      expect(result.goal.targetAmount).toBe(900);
    });

    it("refuses a change that leaves nothing set", async () => {
      const { service, query } = updateSetup(makeGoalRow({ targetDate: null, label: null }));
      await expect(
        service.updateGoal("u-1", "g-1", { targetAmount: null, label: "" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(query).not.toHaveBeenCalled();
    });

    it("answers a stale If-Match with 412", async () => {
      const { service, txGoalRepo, query } = updateSetup(makeGoalRow());
      txGoalRepo.createQueryBuilder.mockImplementation(() => {
        const qb = {
          update: () => qb,
          set: () => qb,
          where: () => qb,
          execute: async () => ({ affected: 0 }),
          getCount: async () => 1,
        };
        return qb;
      });
      await expect(
        service.updateGoal("u-1", "g-1", { targetAmount: 1 }, new Date("2026-11-01T00:00:00Z")),
      ).rejects.toBeInstanceOf(PreconditionFailedException);
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe("deleteGoal", () => {
    it("deletes only the user's goal, in a transaction, after a locked read of it", async () => {
      const { service, goalRepo, txGoalRepo } = deleteSetup(makeGoalRow());

      expect(await service.deleteGoal("u-1", "g-1")).toEqual({ deleted: true });
      expect(goalRepo.manager.transaction).toHaveBeenCalledTimes(1);
      expect(txGoalRepo.findOne).toHaveBeenCalledWith({
        where: { id: "g-1", userId: "u-1" },
        lock: { mode: "pessimistic_write" },
      });
      expect(txGoalRepo.delete).toHaveBeenCalledWith({ id: "g-1", userId: "u-1" });
    });

    it("is a 404 when no goal of the user's matches, and deletes nothing", async () => {
      const { service, txGoalRepo } = deleteSetup(null);

      await expect(service.deleteGoal("u-1", "g-other")).rejects.toBeInstanceOf(NotFoundException);
      expect(txGoalRepo.delete).not.toHaveBeenCalled();
    });
  });
});
