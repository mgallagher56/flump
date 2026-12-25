import { ACCOUNT_EXPORT_SCHEMA_VERSION, ACCOUNT_EXPORT_SECTIONS } from "@flump/api-contract";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { AccountDetail } from "../entities/account-detail.entity";
import { AccountGoal } from "../entities/account-goal.entity";
import { Account } from "../entities/account.entity";
import { BusinessMember } from "../entities/business-member.entity";
import { SplitPerson } from "../entities/split-person.entity";
import { Transaction } from "../entities/transaction.entity";
import { assertBusinessIsTheirsAlone, leaveBusiness } from "../modules/privacy/business-leave";
import { exportNotes } from "../modules/privacy/export-notes";
import { leaveHousehold } from "../modules/privacy/household-leave";
import { forgetSplitCosts } from "../modules/privacy/split-costs-leave";
import { forgetViewedAccess } from "../modules/privacy/view-access-leave";
import type { RemovedCounts, UserData } from "../user-data/user-data";
import { CASCADE_ONLY_TABLES, USER_DATA_REGISTRY, USER_LINKED_TABLES } from "./user-data-registry";

/**
 * Rows keyed to the user's account ids, whatever their user_id (the same belt and braces the reset
 * uses).
 */
async function removeAccountStrays(manager: EntityManager, userId: string): Promise<RemovedCounts> {
  const accounts = await manager
    .getRepository(Account)
    .find({ where: { userId }, select: { id: true } });
  if (accounts.length === 0) {
    return {};
  }
  const where = { accountId: In(accounts.map((a) => a.id)) };
  const transactions = await manager.getRepository(Transaction).delete(where);
  const accountDetails = await manager.getRepository(AccountDetail).delete(where);
  const accountGoals = await manager.getRepository(AccountGoal).delete(where);
  return {
    transactions: transactions.affected ?? 0,
    accountDetails: accountDetails.affected ?? 0,
    accountGoals: accountGoals.affected ?? 0,
  };
}

/** What Flump holds on a person, for the shared deletion, export, reset and write fence. */
export const FLUMP_USER_DATA: UserData = {
  tables: USER_DATA_REGISTRY,
  linkedTables: USER_LINKED_TABLES,
  cascadeOnlyTables: CASCADE_ONLY_TABLES,
  export: {
    schemaVersion: ACCOUNT_EXPORT_SCHEMA_VERSION,
    sections: Object.keys(ACCOUNT_EXPORT_SECTIONS),
    notes: exportNotes,
    holdsMore: async (dataSource, userId) => {
      const mine = { where: { memberUserId: userId } };
      const inGroup = await dataSource.getRepository(SplitPerson).exists(mine);
      const inBusiness = await dataSource.getRepository(BusinessMember).exists(mine);
      return inGroup || inBusiness;
    },
  },
  erasure: {
    assertAllowed: assertBusinessIsTheirsAlone,
    beforeTables: [
      {
        name: "business",
        run: async (manager, userId) => {
          await leaveBusiness(manager, userId);
          return {};
        },
      },
      {
        // E34 C3: close the person's household (the other person loses only their membership row)
        // and remove their open invitation link; the same function as leaving. Before the tables,
        // because the lockUserData the erasure holds keeps back this person's requests and not the
        // other member's: leaving locks the household row and then, by cascade, the shares (E34
        // C4), while deleting the accounts locks those shares. The other way round, this erasure
        // and the other member leaving at once each held what the other waited for, and one failed.
        name: "household",
        run: async (manager, userId) => {
          const left = await leaveHousehold(manager, userId);
          return { householdsClosed: left.households, invitationsRemoved: left.invitations };
        },
      },
    ],
    afterTables: [
      {
        // The person's groups stay for the others in them, without the person's name, or go when
        // nobody else there has an account. The linked tables' sweep would only blank the link and
        // leave the name.
        name: "split_costs",
        run: forgetSplitCosts,
      },
      {
        // View-only access they were given ends and loses their address; what they gave goes with
        // the linked tables.
        name: "view_access",
        run: async (manager, userId) => {
          await forgetViewedAccess(manager, userId);
          return {};
        },
      },
    ],
    removeStrays: removeAccountStrays,
  },
};
