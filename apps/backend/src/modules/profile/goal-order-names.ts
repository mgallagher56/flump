import type { GoalOrderEntry } from "@flump/api-contract";
import { categorizeAccountType } from "@flump/finance-engine";
import { In, IsNull } from "typeorm";
import type { Repository } from "typeorm";
import type { AccountGoal } from "../../entities/account-goal.entity";
import type { Account } from "../../entities/account.entity";

/**
 * The person's goals and debts an order names, by `kind:id`, with the name its page gives each: a
 * goal with an amount on an open account, and an open card or loan.
 */
export async function goalOrderNames(
  reads: {
    goals: Pick<Repository<AccountGoal>, "find">;
    accounts: Pick<Repository<Account>, "find">;
  },
  userId: string,
  order: ReadonlyArray<GoalOrderEntry>,
): Promise<ReadonlyMap<string, string>> {
  const names = new Map<string, string>();
  if (order.length === 0) {
    return names;
  }
  const idsOf = (wanted: GoalOrderEntry["kind"]) =>
    order.flatMap(({ kind, id }) => (kind === wanted ? [id] : []));
  const goals = await reads.goals.find({
    where: { userId, id: In(idsOf("goal")) },
    select: { id: true, accountId: true, label: true, targetAmount: true },
  });
  const accounts = await reads.accounts.find({
    where: {
      userId,
      id: In([...idsOf("debt"), ...goals.map((goal) => goal.accountId)]),
      closedOn: IsNull(),
    },
    select: { id: true, name: true, type: true },
  });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  for (const { id, accountId, label, targetAmount } of goals) {
    const account = byId.get(accountId);
    if (account && targetAmount !== null) {
      names.set(`goal:${id}`, label?.trim() || account.name);
    }
  }
  for (const id of idsOf("debt")) {
    const account = byId.get(id);
    if (account && categorizeAccountType(account.type) === "debt") {
      names.set(`debt:${id}`, account.name);
    }
  }
  return names;
}
