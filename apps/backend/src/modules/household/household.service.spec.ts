import { HouseholdViewResponse } from "@flump/api-contract";
import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { describeException } from "../../contract/api-exception.filter";
import type { AccountDeletionService } from "../privacy/account-deletion.service";
import { HouseholdService } from "./household.service";

const HOUSEHOLD = "11111111-1111-4111-8111-111111111111";
const ACCOUNT = "22222222-2222-4222-8222-222222222222";
const ACCOUNT_2 = "33333333-3333-4333-8333-333333333333";
const VIEWER = "user_viewer";
const OTHER = "user_other";

type Handler = (sql: string, params: Array<unknown>) => Array<object>;

const queryOf = (handler: Handler) =>
  vi.fn(async (sql: string, params: Array<unknown> = []) => handler(sql, params));

/** A DataSource whose every query, inside a transaction or not, goes to `handler`. */
const fakeDataSource = (handler: Handler) => {
  const query = queryOf(handler);
  const manager = { query };
  const dataSource: DataSource = Object.assign(Object.create(null), {
    manager,
    query,
    transaction: vi.fn(async <T>(fn: (m: typeof manager) => Promise<T>): Promise<T> => fn(manager)),
  });
  return { dataSource, query };
};

const serviceWith = (handler: Handler) => {
  const fake = fakeDataSource(handler);
  const deletion: AccountDeletionService = Object.create(null);
  return { ...fake, service: new HouseholdService(fake.dataSource, deletion) };
};

const sqlOf = (query: ReturnType<typeof queryOf>) => query.mock.calls.map(([sql]) => sql);

/** In a household; `owned` is what the write statement answers. */
const inHousehold =
  (owned: boolean): Handler =>
  (sql) => {
    if (sql.includes(`FOR KEY SHARE OF h`)) {
      return [{ id: HOUSEHOLD }];
    }
    if (sql.includes(`"household_shared_accounts"`)) {
      return [{ owned }];
    }
    return [];
  };

const caught = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
};

/** The view query's row for one account, as `pg` returns it. */
interface ViewRowFields {
  id: string | null;
  user_id: string | null;
  name: string | null;
  type: string | null;
  balance: string | null;
  ownership?: string;
  share_percent?: number;
  history?: Array<{ year: number; month: number; value: number }>;
}

const viewRow = (fields: ViewRowFields) => ({
  household_id: HOUSEHOLD,
  account_subtype: null,
  interest_rate: null,
  monthly_contribution: null,
  credit_limit: null,
  promo_zero_percent_until: null,
  term_months: null,
  fixed_rate_end_date: null,
  is_current: true,
  currency: "GBP",
  ownership: "sole",
  share_percent: null,
  linked_account_id: null,
  repayment_type: null,
  history: null,
  ...fields,
});

describe("HouseholdService per-item sharing and the household view (E34 C4)", () => {
  const saved = process.env.HOUSEHOLD_ENABLED;
  beforeEach(() => {
    process.env.HOUSEHOLD_ENABLED = "true";
  });
  afterEach(() => {
    if (saved === undefined) {
      delete process.env.HOUSEHOLD_ENABLED;
    } else {
      process.env.HOUSEHOLD_ENABLED = saved;
    }
  });

  describe("updateSharedAccount", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(inHousehold(true));
      const error = await caught(service.updateSharedAccount(VIEWER, ACCOUNT, true));
      expect(describeException(error)).toMatchObject({ status: 404, code: "not_found" });
      expect(query).not.toHaveBeenCalled();
    });

    it("shares the caller's own account: the insert checks ownership and membership itself", async () => {
      const { service, query } = serviceWith(inHousehold(true));
      await expect(service.updateSharedAccount(VIEWER, ACCOUNT, true)).resolves.toEqual({
        accountId: ACCOUNT,
        shared: true,
      });
      const sqls = sqlOf(query);
      // The user-data lock first, then the household row, then the one write.
      expect(sqls[0]).toContain("pg_advisory_xact_lock_shared");
      expect(sqls[1]).toContain("FOR KEY SHARE OF h");
      const write = query.mock.calls[2] ?? ["", []];
      expect(write[1]).toEqual([VIEWER, ACCOUNT, HOUSEHOLD]);
      const insert = write[0].slice(write[0].indexOf("INSERT INTO"));
      expect(insert).toContain(`WHERE a."id" = $2 AND a."user_id" = $1`);
      expect(insert).toContain(`v."user_id" = a."user_id" AND v."household_id" = $3`);
      expect(sqls).toHaveLength(3);
    });

    it("stops sharing: deletes only the caller's own share of their own account", async () => {
      const { service, query } = serviceWith(inHousehold(true));
      await expect(service.updateSharedAccount(VIEWER, ACCOUNT, false)).resolves.toEqual({
        accountId: ACCOUNT,
        shared: false,
      });
      const write = query.mock.calls[2] ?? ["", []];
      expect(write[1]).toEqual([VIEWER, ACCOUNT]);
      expect(write[0]).toContain(`DELETE FROM "household_shared_accounts" s`);
      expect(write[0]).toContain(`s."account_id" = $2 AND s."user_id" = $1`);
      expect(write[0]).not.toContain("INSERT");
    });

    it("another person's account and a missing id get the same 404", async () => {
      for (const shared of [true, false]) {
        const { service } = serviceWith(inHousehold(false));
        const someoneElses = await caught(service.updateSharedAccount(VIEWER, ACCOUNT, shared));
        const malformed = await caught(service.updateSharedAccount(VIEWER, "not-an-id", shared));
        expect(describeException(someoneElses)).toEqual({
          status: 404,
          code: "not_found",
          message: "Account not found",
        });
        expect(describeException(malformed)).toEqual(describeException(someoneElses));
      }
    });

    it("a `shared` that is not a boolean is a 400 before any query, never an unshare", async () => {
      for (const shared of ["false", "true", undefined, null, 0]) {
        const { service, query } = serviceWith(inHousehold(true));
        const error = await caught(service.updateSharedAccount(VIEWER, ACCOUNT, shared));
        expect(describeException(error)).toMatchObject({
          status: 400,
          code: "validation_failed",
        });
        expect(error).toMatchObject({
          response: { issues: [expect.objectContaining({ path: "body.shared" })] },
        });
        expect(query).not.toHaveBeenCalled();
      }
    });

    it("a malformed id is refused before any query", async () => {
      const { service, query } = serviceWith(inHousehold(true));
      await caught(service.updateSharedAccount(VIEWER, 42, true));
      await caught(service.updateSharedAccount(VIEWER, undefined, true));
      expect(query).not.toHaveBeenCalled();
    });

    it("in no household: household_not_found, and nothing is written", async () => {
      const { service, query } = serviceWith(() => []);
      const error = await caught(service.updateSharedAccount(VIEWER, ACCOUNT, true));
      expect(describeException(error)).toEqual({
        status: 404,
        code: "household_not_found",
        message: "You are not in a household.",
      });
      expect(sqlOf(query).some((s) => s.includes("household_shared_accounts"))).toBe(false);
    });

    it("an account deleted between the check and the insert is the same 404", async () => {
      const { service } = serviceWith((sql) => {
        if (sql.includes(`FOR KEY SHARE OF h`)) {
          return [{ id: HOUSEHOLD }];
        }
        if (sql.includes(`"household_shared_accounts"`)) {
          throw Object.assign(new Error("fk"), { code: "23503" });
        }
        return [];
      });
      const error = await caught(service.updateSharedAccount(VIEWER, ACCOUNT, true));
      expect(describeException(error)).toMatchObject({ status: 404, message: "Account not found" });
    });

    it("any other database error is not hidden", async () => {
      const boom = new Error("boom");
      const { service } = serviceWith((sql) => {
        if (sql.includes(`"household_shared_accounts"`)) {
          throw boom;
        }
        return sql.includes("FOR KEY SHARE OF h") ? [{ id: HOUSEHOLD }] : [];
      });
      await expect(service.updateSharedAccount(VIEWER, ACCOUNT, true)).rejects.toBe(boom);
    });
  });

  describe("view", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(() => []);
      expect(describeException(await caught(service.view(VIEWER)))).toMatchObject({
        status: 404,
      });
      expect(query).not.toHaveBeenCalled();
    });

    it("in no household: household_not_found", async () => {
      const { service } = serviceWith(() => []);
      expect(describeException(await caught(service.view(VIEWER)))).toEqual({
        status: 404,
        code: "household_not_found",
        message: "You are not in a household.",
      });
    });

    it("nothing shared: no accounts and a zero net worth, with no count or placeholder", async () => {
      const { service } = serviceWith(() => [
        viewRow({ id: null, user_id: null, name: null, type: null, balance: null }),
      ]);
      const body = await service.view(VIEWER);
      expect(body).toEqual({
        accounts: [],
        netWorth: { netWorth: 0, totalAssets: 0, totalLiabilities: 0 },
        netWorthHistory: [],
      });
      expect(HouseholdViewResponse.parse(body)).toEqual(body);
    });

    it("lists both members' shared accounts and the household net worth over them", async () => {
      const { service } = serviceWith(() => [
        viewRow({
          id: ACCOUNT,
          user_id: VIEWER,
          name: "House bills",
          type: "Current",
          balance: "1000.00",
          ownership: "joint",
          share_percent: 30,
          history: [{ year: 2026, month: 11, value: 900 }],
        }),
        viewRow({
          id: ACCOUNT_2,
          user_id: VIEWER,
          name: "Rainy day",
          type: "Saving",
          balance: "2500.00",
        }),
        viewRow({
          id: "b1",
          user_id: OTHER,
          name: "Car loan",
          type: "Loan",
          balance: "-4000.00",
          ownership: "joint",
        }),
        viewRow({ id: "b2", user_id: OTHER, name: "Workplace", type: "Pension", balance: "20000" }),
      ]);
      const body = await service.view(VIEWER);
      expect(HouseholdViewResponse.parse(body)).toEqual(body);
      // Ordered by name: Car loan, House bills, Rainy day, Workplace.
      expect(body.accounts).toEqual([
        {
          accountId: null,
          name: "Car loan",
          type: "Loan",
          accountSubtype: null,
          ownership: "joint",
          wholeBalance: -4000,
          // The other member's account: no share of it is the caller's to show.
          myShare: null,
          addedBy: "other",
          history: [],
        },
        {
          accountId: ACCOUNT,
          name: "House bills",
          type: "Current",
          accountSubtype: null,
          ownership: "joint",
          wholeBalance: 1000,
          // 30% of 1,000.00 = 300.00.
          myShare: 300,
          addedBy: "you",
          history: [{ year: 2026, month: 11, value: 900 }],
        },
        {
          accountId: ACCOUNT_2,
          name: "Rainy day",
          type: "Saving",
          accountSubtype: null,
          ownership: "sole",
          wholeBalance: 2500,
          myShare: null,
          addedBy: "you",
          history: [],
        },
        {
          accountId: null,
          name: "Workplace",
          type: "Pension",
          accountSubtype: null,
          ownership: "sole",
          wholeBalance: 20_000,
          myShare: null,
          addedBy: "other",
          history: [],
        },
      ]);
      // Worked by hand, with the default net worth choices (pensions left out):
      // assets: House bills at the caller's 30% share, 1,000.00 x 0.30 = 300.00, plus Rainy day
      // 2,500.00 = 2,800.00. The Workplace pension (20,000.00) is not counted.
      // liabilities: Car loan, joint with no share saved, so 50% of 4,000.00 = 2,000.00.
      // net worth: 2,800.00 - 2,000.00 = 800.00.
      expect(body.netWorth).toEqual({ netWorth: 800, totalAssets: 2800, totalLiabilities: 2000 });
      // Only House bills has a saved month: 900.00 at the caller's 30% share = 270.00.
      expect(body.netWorthHistory).toEqual([
        {
          month: "2026-11",
          netWorth: 270,
          totalAssets: 270,
          totalLiabilities: 0,
          allCarried: false,
        },
      ]);
      // Never the other member's id or account ids.
      expect(JSON.stringify(body)).not.toMatch(/user_other|"b1"|"b2"/);
    });

    it("the same shared rows give the same net worth whichever member is viewing (G3)", async () => {
      const rows = (viewer: string) => () => [
        viewRow({ id: "x1", user_id: viewer, name: "Bills", type: "Current", balance: "120.50" }),
        viewRow({
          id: "y1",
          user_id: viewer === VIEWER ? OTHER : VIEWER,
          name: "Card",
          type: "Credit Card",
          balance: "-20.50",
        }),
      ];
      const asViewer = await serviceWith(rows(VIEWER)).service.view(VIEWER);
      const asOther = await serviceWith(rows(OTHER)).service.view(OTHER);
      // 120.50 - 20.50 = 100.00 either way.
      expect(asViewer.netWorth).toEqual({
        netWorth: 100,
        totalAssets: 120.5,
        totalLiabilities: 20.5,
      });
      expect(asOther.netWorth).toEqual(asViewer.netWorth);
    });

    it("the monthly history uses the stored shares and the engine's signs, as the net worth does", async () => {
      const { service } = serviceWith(() => [
        viewRow({
          id: ACCOUNT,
          user_id: VIEWER,
          name: "Card",
          type: "Credit Card",
          balance: "600",
          history: [
            { year: 2026, month: 10, value: 500 },
            { year: 2026, month: 11, value: 600 },
          ],
        }),
        viewRow({
          id: "b1",
          user_id: OTHER,
          name: "Joint savings",
          type: "Saving",
          balance: "10000",
          ownership: "joint",
          share_percent: 70,
          history: [{ year: 2026, month: 10, value: 10_000 }],
        }),
        viewRow({
          id: "b2",
          user_id: OTHER,
          name: "Student loan",
          type: "Student Loan",
          balance: "20000",
          history: [{ year: 2026, month: 10, value: 20_000 }],
        }),
      ]);
      const body = await service.view(VIEWER);
      // October: joint savings at the other member's stored 70% share, 10,000 x 0.70 = 7,000;
      // the card saved as +500 is 500 owed; the student loan is left out by default.
      // Net worth 7,000 - 500 = 6,500.
      // November: savings carried at 7,000; card 600 owed. Net worth 7,000 - 600 = 6,400, which is
      // the view's net worth, since every saved balance is its November value.
      expect(body.netWorthHistory).toEqual([
        {
          month: "2026-10",
          netWorth: 6500,
          totalAssets: 7000,
          totalLiabilities: 500,
          allCarried: false,
        },
        {
          month: "2026-11",
          netWorth: 6400,
          totalAssets: 7000,
          totalLiabilities: 600,
          allCarried: false,
        },
      ]);
      expect(body.netWorth.netWorth).toBe(6400);
    });
  });
});
