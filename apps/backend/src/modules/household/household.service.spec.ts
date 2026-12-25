import {
  HouseholdBudgetResponse,
  HouseholdChildBenefitChargeResponse,
  HouseholdRetirementResponse,
  HouseholdViewResponse,
} from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { profileFactsFromProfile } from "@flump/finance-engine";
import type { RetirementPageRows } from "@flump/finance-engine/retirement";
import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { describeException } from "../../contract/api-exception.filter";
import type { FeatureStatesService } from "../../features/feature-states.service";
import { encryptName, NameCipherError } from "../../security/name-cipher";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { AccountDeletionService } from "../privacy/account-deletion.service";
import { householdBudgetIn, readHouseholdBudget } from "./household-budget-rows";
import { loadIncomeComparisonFacts } from "./household-income-comparison-rows";
import { loadRetirementRows } from "./household-retirement-rows";
import { HouseholdService } from "./household.service";

vi.mock("./household-budget-rows", () => ({
  householdBudgetIn: vi.fn(),
  readHouseholdBudget: vi.fn(),
}));
vi.mock("./household-retirement-rows", async (original) => ({
  ...(await original<object>()),
  loadRetirementRows: vi.fn(),
}));
vi.mock("./household-income-comparison-rows", () => ({ loadIncomeComparisonFacts: vi.fn() }));

const HOUSEHOLD = "11111111-1111-4111-8111-111111111111";
const ACCOUNT = "22222222-2222-4222-8222-222222222222";
const ACCOUNT_2 = "33333333-3333-4333-8333-333333333333";
const VIEWER = "user_viewer";
const OTHER = "user_other";

type Handler = (sql: string, params: Array<unknown>) => Array<object>;

const queryOf = (handler: Handler) =>
  vi.fn(async (sql: string, params: Array<unknown> = []) =>
    // One currency, unless a test says otherwise (authz.household.spec.ts covers two).
    sql.includes(`AS "differ"`) ? [{ differ: false }] : handler(sql, params),
  );

type Work<T> = (m: { query: ReturnType<typeof queryOf> }) => Promise<T>;

/** A DataSource whose every query, inside a transaction or not, goes to `handler`. */
const fakeDataSource = (handler: Handler) => {
  const query = queryOf(handler);
  const manager = { query };
  const dataSource: DataSource = Object.assign(Object.create(null), {
    manager,
    query,
    transaction: vi.fn(
      async <T>(first: string | Work<T>, second?: Work<T>): Promise<T | undefined> =>
        (typeof first === "string" ? second : first)?.(manager),
    ),
  });
  return { dataSource, query };
};

/** Throws when asked, unless a test gives it an answer: amounts in one currency need no rate. */
const ratesFor = vi.fn<ExchangeRatesService["ratesFor"]>();
const exchangeRates: ExchangeRatesService = Object.assign(Object.create(null), { ratesFor });

const serviceWith = (handler: Handler, areas: Partial<Record<string, Array<FeatureKey>>> = {}) => {
  const fake = fakeDataSource(handler);
  const deletion: AccountDeletionService = Object.create(null);
  const features: FeatureStatesService = Object.assign(Object.create(null), {
    enabledFor: async (userId: string) => areas[userId] ?? [],
  });
  return {
    ...fake,
    service: new HouseholdService(fake.dataSource, deletion, exchangeRates, features),
  };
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
  viewer_currency: "GBP",
  account_subtype: null,
  child_money: false,
  held_before: false,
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

/** Name encryption on, with a test key (E36 H4). */
const writeNameMode = () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("RAILWAY_ENVIRONMENT", "");
  vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
  // Low entropy on purpose, built at runtime: a test key must not look like a real secret.
  vi.stubEnv("NAME_ENCRYPTION_KEY", "n".repeat(40));
  vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
};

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
      expect(sqls[1]).toContain("pg_advisory_xact_lock($1");
      expect(sqls[2]).toContain("FOR KEY SHARE OF h");
      const write = query.mock.calls[3] ?? ["", []];
      expect(write[1]).toEqual([VIEWER, ACCOUNT, HOUSEHOLD]);
      const [own = "", insert = ""] = write[0].split("INSERT INTO");
      // The caller's own open account, held so that it cannot be closed at the same moment.
      expect(own).toContain(`WHERE a."id" = $2 AND a."user_id" = $1 AND a."closed_on" IS NULL`);
      expect(own).toContain("FOR SHARE OF a");
      expect(insert).toContain("FROM own");
      expect(insert).toContain(`v."user_id" = own."user_id" AND v."household_id" = $3`);
      expect(sqls).toHaveLength(4);
    });

    it("stops sharing: deletes only the caller's own share of their own account", async () => {
      const { service, query } = serviceWith(inHousehold(true));
      await expect(service.updateSharedAccount(VIEWER, ACCOUNT, false)).resolves.toEqual({
        accountId: ACCOUNT,
        shared: false,
      });
      const write = query.mock.calls[3] ?? ["", []];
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
        conversion: null,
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
          childMoney: false,
          ownership: "joint",
          wholeBalance: -4000,
          // The other member's account: no share of it is the caller's to show.
          myShare: null,
          addedBy: "other",
          history: [],
          original: null,
        },
        {
          accountId: ACCOUNT,
          name: "House bills",
          type: "Current",
          accountSubtype: null,
          childMoney: false,
          ownership: "joint",
          wholeBalance: 1000,
          // 30% of 1,000.00 = 300.00.
          myShare: 300,
          addedBy: "you",
          history: [{ year: 2026, month: 11, value: 900 }],
          original: null,
        },
        {
          accountId: ACCOUNT_2,
          name: "Rainy day",
          type: "Saving",
          accountSubtype: null,
          childMoney: false,
          ownership: "sole",
          wholeBalance: 2500,
          myShare: null,
          addedBy: "you",
          history: [],
          original: null,
        },
        {
          accountId: null,
          name: "Workplace",
          type: "Pension",
          accountSubtype: null,
          childMoney: false,
          ownership: "sole",
          wholeBalance: 20_000,
          myShare: null,
          addedBy: "other",
          history: [],
          original: null,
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

const NOW = new Date("2026-12-20T12:00:00Z");

/** The same figure in every growth case. */
const all = (n: number) => ({ lower: n, middle: n, higher: n });

/**
 * A member's saved rows with no pots: retiring at 67 with a State Pension of `statePensionGbp` a
 * year from 67, born in 1980, so their income is the State Pension alone. Under the £12,570
 * personal allowance it carries no income tax.
 */
const estimate = (
  statePensionGbp: number,
  birthYear = 1980,
  plan: Partial<NonNullable<RetirementPageRows["retirementPlan"]>> = {},
): RetirementPageRows => ({
  userProfile: { birthYear },
  accounts: [],
  budgetEntries: [],
  retirementPlan: {
    retirementAge: 67,
    planToAge: 90,
    statePensionAge: 67,
    statePensionAnnualForecastGbp: statePensionGbp,
    ...plan,
  },
});
/** No saved plan: no estimate. */
const noEstimate = (): RetirementPageRows => ({ ...estimate(0), retirementPlan: null });

type KeptRows = Map<unknown, { estimate: unknown; at: Date | null }>;
const KeptWrite = z.tuple([z.string(), z.string().nullable(), z.date().nullable()]);

/** The viewer's household with its target, who shares, and the estimates kept on their rows. */
const sources = (
  target: string | null,
  sharers: Array<string>,
  { kept = new Map(), resetting = [] }: { kept?: KeptRows; resetting?: Array<unknown> } = {},
): Handler => {
  const rowOf = (user: unknown) => ({
    retirement_estimate: kept.get(user)?.estimate ?? null,
    retirement_estimate_at: kept.get(user)?.at ?? null,
  });
  return (sql, params) => {
    if (sql.includes("pg_try_advisory_xact_lock_shared")) {
      return [{ locked: !resetting.some((user) => String(params[0]).includes(String(user))) }];
    }
    if (sql.includes("FOR NO KEY UPDATE")) {
      return sharers.includes(String(params[0])) ? [rowOf(params[0])] : [];
    }
    if (sql.includes(`SET "retirement_estimate"`)) {
      const [user, estimate, at] = KeptWrite.parse(params);
      kept.set(user, { estimate: estimate === null ? null : JSON.parse(estimate), at });
      return [];
    }
    if (sql.includes("FOR KEY SHARE OF h")) {
      return [{ household_id: HOUSEHOLD, retirement_target_yearly_gbp: target }];
    }
    if (sql.includes(`"shares_retirement_estimate" = true`)) {
      return sharers.map((user_id) => ({ user_id, country: null, ...rowOf(user_id) }));
    }
    return [];
  };
};

describe("HouseholdService retirement for two (E34 C6)", () => {
  const saved = process.env.HOUSEHOLD_ENABLED;
  beforeEach(() => {
    process.env.HOUSEHOLD_ENABLED = "true";
    vi.mocked(loadRetirementRows).mockReset();
  });
  afterEach(() => {
    if (saved === undefined) {
      delete process.env.HOUSEHOLD_ENABLED;
    } else {
      process.env.HOUSEHOLD_ENABLED = saved;
    }
  });

  describe("updateRetirementSharing", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(() => []);
      const error = await caught(service.updateRetirementSharing(VIEWER, true));
      expect(describeException(error)).toMatchObject({ status: 404, code: "not_found" });
      expect(query).not.toHaveBeenCalled();
    });

    it("writes only the caller's own row, under the user-data lock", async () => {
      const { service, query } = serviceWith((sql) =>
        sql.includes("UPDATE") ? [{ shares_retirement_estimate: true }] : [],
      );
      await expect(service.updateRetirementSharing(VIEWER, true)).resolves.toEqual({
        sharesRetirementEstimate: true,
      });
      const sqls = sqlOf(query);
      expect(sqls[0]).toContain("pg_advisory_xact_lock_shared");
      expect(sqls[1]).toContain(`SET "shares_retirement_estimate" = $2`);
      expect(sqls[1]).toContain(`WHERE "user_id" = $1`);
      expect(query.mock.calls[1]?.[1]).toEqual([VIEWER, true]);
    });

    it("a `shares` that is not a boolean is a 400 before any query, never an unshare", async () => {
      for (const shares of ["false", undefined, null, 0]) {
        const { service, query } = serviceWith(() => []);
        const error = await caught(service.updateRetirementSharing(VIEWER, shares));
        expect(describeException(error)).toMatchObject({ status: 400, code: "validation_failed" });
        expect(error).toMatchObject({
          response: { issues: [expect.objectContaining({ path: "body.shares" })] },
        });
        expect(query).not.toHaveBeenCalled();
      }
    });

    it("in no household: 404 household_not_found", async () => {
      const { service } = serviceWith(() => []);
      const error = await caught(service.updateRetirementSharing(VIEWER, false));
      expect(describeException(error)).toMatchObject({ status: 404, code: "household_not_found" });
    });
  });

  describe("updateRetirementTarget", () => {
    it("the UPDATE itself checks the caller is a member of the household it writes", async () => {
      const { service, query } = serviceWith((sql) =>
        sql.includes("UPDATE") ? [{ retirement_target_yearly_gbp: "40000.50" }] : [],
      );
      await expect(service.updateRetirementTarget(VIEWER, 40_000.5)).resolves.toEqual({
        yearlyGbp: 40_000.5,
      });
      const write = query.mock.calls[1] ?? ["", []];
      expect(write[0]).toContain(`UPDATE "households" h SET "retirement_target_yearly_gbp" = $2`);
      expect(write[0]).toContain(`v."household_id" = h."id" AND v."user_id" = $1`);
      expect(write[1]).toEqual([VIEWER, 40_000.5]);
    });

    it("null clears it", async () => {
      const { service, query } = serviceWith((sql) =>
        sql.includes("UPDATE") ? [{ retirement_target_yearly_gbp: null }] : [],
      );
      await expect(service.updateRetirementTarget(VIEWER, null)).resolves.toEqual({
        yearlyGbp: null,
      });
      expect(query.mock.calls[1]?.[1]).toEqual([VIEWER, null]);
    });

    it("a negative, string, missing or over-precise target is a 400 before any query", async () => {
      for (const value of [-0.01, "40000", undefined, 1.234, 1e10]) {
        const { service, query } = serviceWith(() => []);
        const error = await caught(service.updateRetirementTarget(VIEWER, value));
        expect(describeException(error), String(value)).toMatchObject({ status: 400 });
        expect(error).toMatchObject({
          response: { issues: [expect.objectContaining({ path: "body.yearlyGbp" })] },
        });
        expect(query).not.toHaveBeenCalled();
      }
    });

    it("in no household (no row updated): 404 household_not_found", async () => {
      const { service } = serviceWith(() => []);
      const error = await caught(service.updateRetirementTarget(VIEWER, 1));
      expect(describeException(error)).toMatchObject({ status: 404, code: "household_not_found" });
    });
  });

  describe("retirement", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(sources(null, [OTHER]));
      const error = await caught(service.retirement(VIEWER, NOW));
      expect(describeException(error)).toMatchObject({ status: 404, code: "not_found" });
      expect(query).not.toHaveBeenCalled();
    });

    it("in no household: 404 household_not_found, and no one's rows are read", async () => {
      const { service } = serviceWith(() => []);
      const error = await caught(service.retirement(VIEWER, NOW));
      expect(describeException(error)).toMatchObject({ status: 404, code: "household_not_found" });
      expect(loadRetirementRows).not.toHaveBeenCalled();
    });

    it("reads only the members who share, holding their rows in the same transaction", async () => {
      vi.mocked(loadRetirementRows).mockResolvedValue(estimate(10_000));
      const { service, query, dataSource } = serviceWith(sources(null, [OTHER]));
      const body = HouseholdRetirementResponse.parse(await service.retirement(VIEWER, NOW));
      const sqls = sqlOf(query);
      expect(sqls[0]).toContain("FOR KEY SHARE OF h");
      expect(sqls[1]).toContain(`m."household_id" = $1 AND m."shares_retirement_estimate" = true`);
      expect(sqls[1]).toContain("FOR SHARE");
      // Then the sharer's own row is held, and the estimate kept on it, before the answer is read.
      expect(sqls.findIndex((q) => q.includes("FOR NO KEY UPDATE"))).toBeGreaterThan(1);
      expect(query.mock.calls[1]?.[1]).toEqual([HOUSEHOLD, VIEWER]);
      // Only the sharer's rows are read, with the transaction's own manager.
      expect(vi.mocked(loadRetirementRows).mock.calls).toEqual([[dataSource.manager, OTHER]]);
      // By hand: a £10,000.00 State Pension under the personal allowance, no pots: £10,000.00.
      // Born 1980, 46 now: retiring at 67 is ahead, so that age is sent.
      expect(body.members).toEqual([
        {
          addedBy: "other",
          retirementAge: 67,
          alreadyRetired: false,
          yearlyIncomeAfterTaxGbp: { lower: 10_000, middle: 10_000, higher: 10_000 },
          incomeUnavailable: null,
          includesStatePension: true,
          statePensionYearlyGbp: 10_000,
        },
      ]);
    });

    it("a member whose plan has ended by the later retirement says so, with no total", async () => {
      vi.mocked(loadRetirementRows).mockImplementation(async (_m, userId) =>
        userId === VIEWER ? estimate(10_000) : estimate(8000, 1950),
      );
      const { service } = serviceWith(sources(null, [VIEWER, OTHER]));
      const body = HouseholdRetirementResponse.parse(await service.retirement(VIEWER, NOW));
      // By hand: born 1950, 2026 - 1950 = 76 now. You (46) retire at 67 in 21 years, when they
      // are 76 + 21 = 97, past their plan to 90: their plan has ended, so no total.
      expect(body.members[1]).toMatchObject({
        yearlyIncomeAfterTaxGbp: null,
        incomeUnavailable: "planEnded",
      });
      expect(body.members[0]?.incomeUnavailable).toBeNull();
      expect(body.combined).toBeNull();
    });

    it("a Scottish member with no Scottish rates says tax was not worked out", async () => {
      // By hand: worked out in the 2027/28 tax year (1 May 2027), which has no Scottish rates, so
      // their income tax is refused and no after-tax figure exists. They are 47 and retire at 67,
      // inside their plan to 90, so the plan has not ended: the reason is the tax.
      const rows = estimate(10_000);
      vi.mocked(loadRetirementRows).mockResolvedValue({
        ...rows,
        userProfile: { birthYear: 1980, taxRegion: "SCOTLAND" },
      });
      const { service } = serviceWith(sources(null, [OTHER]));
      const body = HouseholdRetirementResponse.parse(
        await service.retirement(VIEWER, new Date("2027-05-01T12:00:00Z")),
      );
      expect(body.members).toEqual([
        {
          addedBy: "other",
          retirementAge: 67,
          alreadyRetired: false,
          yearlyIncomeAfterTaxGbp: null,
          incomeUnavailable: "taxNotWorkedOut",
          includesStatePension: false,
          statePensionYearlyGbp: 10_000,
        },
      ]);
      expect(body.combined).toBeNull();
    });

    it("a member already retired is sent with no age, and the combined block has none", async () => {
      vi.mocked(loadRetirementRows).mockImplementation(async (_m, userId) =>
        userId === VIEWER ? estimate(10_000) : estimate(8000, 1958),
      );
      const { service } = serviceWith(sources(null, [VIEWER, OTHER]));
      const body = HouseholdRetirementResponse.parse(await service.retirement(VIEWER, NOW));
      // By hand: born 1958, 2026 - 1958 = 68 now, saved retirement at 67 has passed: no age (not
      // 67, not 68). When you retire in 21 years they are 89, inside their plan to 90; their income
      // then is the State Pension alone, £8,000.00, under the personal allowance.
      expect(body.members[1]).toEqual({
        addedBy: "other",
        retirementAge: null,
        alreadyRetired: true,
        yearlyIncomeAfterTaxGbp: all(8000),
        incomeUnavailable: null,
        includesStatePension: true,
        statePensionYearlyGbp: 8000,
      });
      // By hand: £10,000.00 + £8,000.00 = £18,000.00, the sum of the two cards.
      expect(body.combined).toEqual({
        fromLaterRetirement: true,
        yearlyIncomeAfterTaxGbp: all(18_000),
      });
      expect(JSON.stringify(body)).not.toMatch(/\b(68|89)\b/);
    });

    it("sends the first to retire's own income for the years before the other does, and no pay", async () => {
      vi.mocked(loadRetirementRows).mockImplementation(async (_m, userId) =>
        userId === VIEWER ? estimate(10_000) : estimate(8000, 1958),
      );
      const { service } = serviceWith(sources("30000.00", [VIEWER, OTHER]));
      const body = HouseholdRetirementResponse.parse(await service.retirement(VIEWER, NOW));
      expect(body.beforeBothRetired).toEqual({
        retiredFirst: "other",
        yearlyIncomeAfterTaxGbp: all(8000),
        includesStatePension: true,
      });
    });

    it("counts a final salary pension only for a member with that area on", async () => {
      vi.mocked(loadRetirementRows).mockImplementation(async () =>
        estimate(2000, 1980, {
          finalSalaryPensions: [
            { fromAge: 67, yearlyAmount: 5000, risesWithPrices: true, paidFromSalary: false },
          ],
        }),
      );
      const { service } = serviceWith(sources(null, [VIEWER, OTHER]), {
        [OTHER]: ["retirementFinalSalary"],
      });
      const body = await service.retirement(VIEWER, NOW);
      // By hand: £2,000.00 of State Pension; the other's £5,000.00 pension on top is £7,000.00.
      expect(body.members.map((m) => m.yearlyIncomeAfterTaxGbp)).toEqual([all(2000), all(7000)]);
    });

    it("a sharer with no estimate reads the same as a member who does not share (G3)", async () => {
      vi.mocked(loadRetirementRows).mockResolvedValue(noEstimate());
      const sharing = serviceWith(sources("30000.00", [OTHER]));
      const notSharing = serviceWith(sources("30000.00", []));
      const a = await sharing.service.retirement(VIEWER, NOW);
      const b = await notSharing.service.retirement(VIEWER, NOW);
      expect(a).toEqual(b);
      // By hand: no one to add up, so no total and nothing to compare with the £30,000.00 target.
      expect(a).toEqual({
        members: [],
        beforeBothRetired: null,
        combined: null,
        target: { yearlyGbp: 30_000, differenceGbp: null },
      });
    });

    describe("worked out at most once every 30 days (owner, 24 December 2026; DPIA 12F)", () => {
      const DAY = 24 * 60 * 60 * 1000;
      const on = (days: number, ms = 0) => new Date(NOW.getTime() + days * DAY + ms);

      it("holds the year the other's figures are for, however often the viewer moves their own age", async () => {
        // The other, born 1970, is 56 and retires at 67 in 11 years with £8,000.00 a year.
        let viewer = estimate(10_000, 1980);
        vi.mocked(loadRetirementRows).mockImplementation(async (_m, user) =>
          user === VIEWER ? viewer : estimate(8000, 1970),
        );
        const { service } = serviceWith(sources(null, [VIEWER, OTHER]));
        const first = await service.retirement(VIEWER, NOW);
        expect(first.beforeBothRetired?.retiredFirst).toBe("other");
        // Born 1960, the viewer would retire first: only seen once 30 days have passed.
        viewer = estimate(10_000, 1960);
        expect(await service.retirement(VIEWER, on(1))).toEqual(first);
        expect(await service.retirement(OTHER, on(30, -1))).toMatchObject({
          beforeBothRetired: { yearlyIncomeAfterTaxGbp: all(8000) },
        });
        expect((await service.retirement(VIEWER, on(30))).beforeBothRetired?.retiredFirst).toBe(
          "you",
        );
      });

      it("keeps nothing for a member with no estimate, and works it out once there is one", async () => {
        const kept: KeptRows = new Map();
        vi.mocked(loadRetirementRows).mockResolvedValue(noEstimate());
        const { service } = serviceWith(sources(null, [OTHER], { kept }));
        expect((await service.retirement(VIEWER, NOW)).members).toEqual([]);
        expect(kept.get(OTHER)).toEqual({ estimate: null, at: null });
        vi.mocked(loadRetirementRows).mockResolvedValue(estimate(8000));
        expect((await service.retirement(VIEWER, on(0, 1))).members).toHaveLength(1);
      });

      it("after a financial data reset, leaves the member out until the 30 days end", async () => {
        vi.mocked(loadRetirementRows).mockResolvedValue(estimate(8000));
        const kept: KeptRows = new Map([[OTHER, { estimate: null, at: NOW }]]);
        const { service } = serviceWith(sources(null, [OTHER], { kept }));
        expect((await service.retirement(VIEWER, on(29))).members).toEqual([]);
        expect(loadRetirementRows).not.toHaveBeenCalled();
        expect((await service.retirement(VIEWER, on(30))).members).toHaveLength(1);
      });

      it("replaces an estimate kept in a shape it cannot read, without breaking the view", async () => {
        vi.mocked(loadRetirementRows).mockResolvedValue(estimate(8000));
        const kept: KeptRows = new Map([[OTHER, { estimate: { currentAge: 46 }, at: NOW }]]);
        const { service } = serviceWith(sources(null, [OTHER], { kept }));
        expect((await service.retirement(VIEWER, on(1))).members).toHaveLength(1);
        expect(kept.get(OTHER)?.at).toEqual(on(1));
      });

      it("reads nothing of a member whose data is being erased or reset", async () => {
        const { service } = serviceWith(sources(null, [OTHER], { resetting: [OTHER] }));
        expect((await service.retirement(VIEWER, NOW)).members).toEqual([]);
        expect(loadRetirementRows).not.toHaveBeenCalled();
      });

      it("a kept estimate is a year on once the year turns", async () => {
        // Born 1960, kept in December 2026 at 66 with retirement at 67, so ahead; in January 2027
        // they are 67 and retired, with no age sent.
        const kept: KeptRows = new Map();
        const december = new Date("2026-12-20T12:00:00Z");
        const january = new Date("2027-01-05T12:00:00Z");
        vi.mocked(loadRetirementRows).mockResolvedValue(estimate(8000, 1960));
        const { service } = serviceWith(sources(null, [OTHER], { kept }));
        expect((await service.retirement(VIEWER, december)).members[0]).toMatchObject({
          retirementAge: 67,
          alreadyRetired: false,
        });
        expect((await service.retirement(VIEWER, january)).members[0]).toMatchObject({
          retirementAge: null,
          alreadyRetired: true,
          yearlyIncomeAfterTaxGbp: all(8000),
        });
        expect(kept.get(OTHER)?.at).toEqual(december);
      });
    });

    it("adds both shared estimates and compares the total with the household target", async () => {
      vi.mocked(loadRetirementRows).mockImplementation(async (_m, userId) =>
        userId === VIEWER ? estimate(10_000) : estimate(8000.5),
      );
      const { service } = serviceWith(sources("25000.00", [VIEWER, OTHER]));
      const body = await service.retirement(VIEWER, NOW);
      // By hand: £10,000.00 + £8,000.50 = £18,000.50 in every case (no pots, no tax); less the
      // £25,000.00 target: -£6,999.50. Each State Pension stays with its person.
      expect(body.combined?.yearlyIncomeAfterTaxGbp).toEqual(all(18_000.5));
      expect(body.target).toEqual({ yearlyGbp: 25_000, differenceGbp: all(-6999.5) });
      expect(body.members.map((m) => [m.addedBy, m.statePensionYearlyGbp])).toEqual([
        ["you", 10_000],
        ["other", 8000.5],
      ]);
    });
  });
});

/** An employed member in England with no pension: adjusted net income is the salary. */
const salaryFacts = (annualSalary: number | null) =>
  profileFactsFromProfile({
    annualSalary,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    pensionPercent: 0,
    isSalarySacrifice: false,
    studentLoanPlans: [],
  });

/** The stored-answer write's parameters: a slot (or null for equal) and a time, never null. */
const StoredWrite = z.object({ slot: z.number().nullable(), at: z.date() });

/** The household row's stored answer: the higher member's slot and when it was worked out. */
interface StoredAnswer {
  slot: number | null;
  at: Date | null;
}

/**
 * A household as the database holds it: each member's switch (null for no such member) and the
 * stored answer. The viewer is slot 1 and the other member slot 2. The stored-answer read, its
 * write and the switch write change `state`; the sources query answers with both members.
 */
const householdState = (
  mine: boolean | null,
  theirs: boolean | null,
  stored?: StoredAnswer,
  viewerSlot: 1 | 2 = 1,
) => ({
  mine,
  theirs,
  stored: stored ?? { slot: null, at: null },
  viewerSlot,
});
type HouseholdState = ReturnType<typeof householdState>;

const householdOf =
  (state: HouseholdState): Handler =>
  (sql, params) => {
    if (sql.includes("FOR NO KEY UPDATE OF h")) {
      return state.mine === null
        ? []
        : [
            {
              id: HOUSEHOLD,
              income_comparison_higher_slot: state.stored.slot,
              income_comparison_worked_out_at: state.stored.at,
            },
          ];
    }
    if (sql.includes(`UPDATE "households"`)) {
      expect(params[0]).toBe(HOUSEHOLD);
      state.stored = StoredWrite.parse({ slot: params[1], at: params[2] });
      return [];
    }
    if (sql.includes(`UPDATE "household_members" SET "shares_income_comparison"`)) {
      const shares = z.boolean().parse(params[1]);
      if (params[0] === VIEWER) {
        state.mine = shares;
      } else {
        state.theirs = shares;
      }
      return [{ shares_income_comparison: shares }];
    }
    if (!sql.includes(`"shares_income_comparison"`) || sql.includes("UPDATE")) {
      return [];
    }
    return [
      ...(state.mine === null
        ? []
        : [
            {
              household_id: HOUSEHOLD,
              user_id: VIEWER,
              slot: state.viewerSlot,
              shares_income_comparison: state.mine,
              country: null,
            },
          ]),
      ...(state.theirs === null
        ? []
        : [
            {
              household_id: HOUSEHOLD,
              user_id: OTHER,
              slot: 3 - state.viewerSlot,
              shares_income_comparison: state.theirs,
              country: null,
            },
          ]),
    ];
  };

/** A household with these switches and nothing stored yet. */
const members = (mine: boolean | null, theirs: boolean | null): Handler =>
  householdOf(householdState(mine, theirs));

/** 21 December 2026, inside the 2026/27 tax year. */
const CB_NOW = new Date("2026-12-21T12:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
/** `days` (and `ms`) after CB_NOW. */
const later = (days: number, ms = 0) => new Date(CB_NOW.getTime() + days * DAY_MS + ms);

/** The Child Benefit answer's body as sent, for comparing bodies byte for byte. */
const chargeBody = async (handler: Handler) =>
  JSON.stringify(await serviceWith(handler).service.childBenefitCharge(VIEWER, CB_NOW));

/** Each member's saved salary, as their own profile gives it. */
const salaries = (viewer: number | null, other: number | null) =>
  vi
    .mocked(loadIncomeComparisonFacts)
    .mockImplementation(async (_m, userId) => salaryFacts(userId === VIEWER ? viewer : other));

describe("HouseholdService the Child Benefit charge for two (E34 C6)", () => {
  const saved = process.env.HOUSEHOLD_ENABLED;
  beforeEach(() => {
    process.env.HOUSEHOLD_ENABLED = "true";
    vi.mocked(loadIncomeComparisonFacts).mockReset();
  });
  afterEach(() => {
    if (saved === undefined) {
      delete process.env.HOUSEHOLD_ENABLED;
    } else {
      process.env.HOUSEHOLD_ENABLED = saved;
    }
  });

  describe("updateIncomeComparisonSharing", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(() => []);
      const error = await caught(service.updateIncomeComparisonSharing(VIEWER, true));
      expect(describeException(error)).toMatchObject({ status: 404, code: "not_found" });
      expect(query).not.toHaveBeenCalled();
    });

    it("writes only the caller's own row, under the user-data lock", async () => {
      const { service, query } = serviceWith((sql) =>
        sql.includes("UPDATE") ? [{ shares_income_comparison: true }] : [],
      );
      await expect(service.updateIncomeComparisonSharing(VIEWER, true)).resolves.toEqual({
        sharesIncomeComparison: true,
      });
      const sqls = sqlOf(query);
      expect(sqls[0]).toContain("pg_advisory_xact_lock_shared");
      expect(sqls[1]).toContain(`SET "shares_income_comparison" = $2`);
      expect(sqls[1]).toContain(`WHERE "user_id" = $1`);
      expect(query.mock.calls[1]?.[1]).toEqual([VIEWER, true]);
    });

    it("a `shares` that is not a boolean is a 400 before any query, never a stop", async () => {
      for (const shares of ["false", undefined, null, 0]) {
        const { service, query } = serviceWith(() => []);
        const error = await caught(service.updateIncomeComparisonSharing(VIEWER, shares));
        expect(describeException(error)).toMatchObject({ status: 400, code: "validation_failed" });
        expect(query).not.toHaveBeenCalled();
      }
    });

    it("in no household (or after leaving): 404 household_not_found", async () => {
      const { service } = serviceWith(() => []);
      const error = await caught(service.updateIncomeComparisonSharing(VIEWER, false));
      expect(describeException(error)).toMatchObject({ status: 404, code: "household_not_found" });
    });
  });

  describe("get", () => {
    it("reports the caller's own comparison switch", async () => {
      const { service } = serviceWith((sql) =>
        sql.includes(`"shares_income_comparison"`) && sql.includes(`FROM "household_members"`)
          ? [
              {
                household_id: HOUSEHOLD,
                shares_joint_summary: false,
                shares_retirement_estimate: false,
                shares_income_comparison: true,
              },
            ]
          : [],
      );
      const body = await service.get(VIEWER);
      expect(body.household?.sharesIncomeComparison).toBe(true);
    });

    describe("the other member's first name (E36 H4: decrypted in app code, never ciphertext)", () => {
      const PROFILE = "33333333-3333-4333-8333-333333333333";
      const withPartnerName = (firstName: string | null) =>
        serviceWith((sql) => {
          if (sql.includes(`p."first_name"`)) {
            return [{ id: PROFILE, first_name: firstName }];
          }
          return sql.includes(`"shares_income_comparison"`) &&
            sql.includes(`FROM "household_members"`)
            ? [
                {
                  household_id: HOUSEHOLD,
                  shares_retirement_estimate: false,
                  shares_income_comparison: false,
                },
              ]
            : [];
        }).service;

      afterEach(() => {
        vi.unstubAllEnvs();
      });

      it("decrypts a stored first name under the partner's profile row, then trims it", async () => {
        writeNameMode();
        const stored = encryptName("user_profiles", "first_name", PROFILE, " Grace ");
        const body = await withPartnerName(stored).get(VIEWER);
        expect(body.household?.withName).toBe("Grace");
      });

      it("fails closed on a stored name that does not decrypt under that row", async () => {
        writeNameMode();
        // Encrypted under another profile row: the AAD does not match.
        const other = encryptName("user_profiles", "first_name", HOUSEHOLD, "Grace");
        await expect(withPartnerName(other).get(VIEWER)).rejects.toThrow(NameCipherError);
      });

      it.each([
        [" Grace ", "Grace"],
        ["   ", null],
        ["", null],
        [null, null],
      ])("with the mode unset, reads %j as stored: %j", async (stored, shown) => {
        vi.stubEnv("NAME_ENCRYPTION_MODE", "");
        const body = await withPartnerName(stored).get(VIEWER);
        expect(body.household?.withName).toBe(shown);
      });
    });
  });

  describe("childBenefitCharge", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(members(true, true));
      const error = await caught(service.childBenefitCharge(VIEWER, CB_NOW));
      expect(describeException(error)).toMatchObject({ status: 404, code: "not_found" });
      expect(query).not.toHaveBeenCalled();
    });

    it("in no household: 404 household_not_found, and no one's profile is read", async () => {
      const { service } = serviceWith(() => []);
      const error = await caught(service.childBenefitCharge(VIEWER, CB_NOW));
      expect(describeException(error)).toMatchObject({ status: 404, code: "household_not_found" });
      expect(loadIncomeComparisonFacts).not.toHaveBeenCalled();
    });

    it("both switched on: one of three words from the saved salaries, and nothing else", async () => {
      // No pensions: adjusted net income is the salary. 80,000 > 70,000.
      for (const [mine, theirs, expected] of [
        [80_000, 70_000, "you"],
        [70_000, 80_000, "other"],
        [70_000, 70_000, "equal"],
      ] as const) {
        salaries(mine, theirs);
        const { service, dataSource } = serviceWith(members(true, true));
        const body = await service.childBenefitCharge(VIEWER, CB_NOW);
        expect(body).toEqual({ higherIncome: expected, taxYear: "2026/27" });
        expect(HouseholdChildBenefitChargeResponse.parse(body)).toEqual(body);
        // Each member's own profile, read in the transaction that holds both rows.
        expect(vi.mocked(loadIncomeComparisonFacts).mock.calls).toEqual([
          [dataSource.manager, VIEWER],
          [dataSource.manager, OTHER],
        ]);
        vi.mocked(loadIncomeComparisonFacts).mockClear();
      }
    });

    it("one switch only: null, and neither profile is read", async () => {
      for (const [mine, theirs] of [
        [true, false],
        [false, true],
        [false, false],
      ] as const) {
        salaries(80_000, 70_000);
        const { service } = serviceWith(members(mine, theirs));
        expect(await service.childBenefitCharge(VIEWER, CB_NOW)).toEqual({
          higherIncome: null,
          taxYear: "2026/27",
        });
        expect(loadIncomeComparisonFacts).not.toHaveBeenCalled();
      }
    });

    it("a member with no usable saved salary: null", async () => {
      for (const [mine, theirs] of [
        [null, 70_000],
        [80_000, null],
        [0, 70_000],
      ] as const) {
        salaries(mine, theirs);
        const { service } = serviceWith(members(true, true));
        expect(await service.childBenefitCharge(VIEWER, CB_NOW)).toEqual({
          higherIncome: null,
          taxYear: "2026/27",
        });
      }
    });

    it("every null body is byte-identical, so it does not say which reason applies", async () => {
      salaries(null, 70_000);
      const noSalary = await chargeBody(members(true, true));
      salaries(80_000, 70_000);
      const bodies = [
        noSalary,
        await chargeBody(members(true, false)),
        await chargeBody(members(false, true)),
        // A household of one (the other member has left), with the caller's switch on.
        await chargeBody(members(true, null)),
      ];
      expect(new Set(bodies)).toEqual(new Set(['{"higherIncome":null,"taxYear":"2026/27"}']));
    });
  });

  describe("childBenefitCharge, worked out at most once every 30 days (DPIA 12B)", () => {
    it("stores each answer as the higher member's slot, null for equal, with the time", async () => {
      for (const [mine, theirs, slot] of [
        [80_000, 70_000, 1],
        [70_000, 80_000, 2],
        [70_000, 70_000, null],
      ] as const) {
        salaries(mine, theirs);
        const state = householdState(true, true);
        await serviceWith(householdOf(state)).service.childBenefitCharge(VIEWER, CB_NOW);
        expect(state.stored).toEqual({ slot, at: CB_NOW });
      }
    });

    it("holds the household row before the member rows, as leaving does", async () => {
      salaries(80_000, 70_000);
      const { service, query } = serviceWith(members(true, true));
      await service.childBenefitCharge(VIEWER, CB_NOW);
      const sqls = sqlOf(query);
      expect(sqls[0]).toContain("FOR NO KEY UPDATE OF h");
      expect(query.mock.calls[0]?.[1]).toEqual([VIEWER]);
      expect(sqls[1]).toContain("FOR SHARE OF m");
    });

    it("within 30 days a changed salary does not change the answer; from 30 days it does", async () => {
      const state = householdState(true, true);
      const { service } = serviceWith(householdOf(state));
      salaries(80_000, 70_000);
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("you");
      // The viewer drops their saved salary below the other's: 60,000 < 70,000.
      salaries(60_000, 70_000);
      vi.mocked(loadIncomeComparisonFacts).mockClear();
      // 30 days less one millisecond: still the stored answer, and no profile is read.
      expect(await service.childBenefitCharge(VIEWER, later(30, -1))).toEqual({
        higherIncome: "you",
        taxYear: "2026/27",
      });
      expect(loadIncomeComparisonFacts).not.toHaveBeenCalled();
      expect(state.stored).toEqual({ slot: 1, at: CB_NOW });
      // 30 days to the millisecond: worked out again from the saved salaries, and stored.
      expect((await service.childBenefitCharge(VIEWER, later(30))).higherIncome).toBe("other");
      expect(state.stored).toEqual({ slot: 2, at: later(30) });
    });

    it("gives the stored answer from each member's side", async () => {
      salaries(80_000, 70_000);
      // Slot 2 (the other member) is higher, stored a day ago.
      const state = householdState(true, true, { slot: 2, at: later(-1) });
      const { service } = serviceWith(householdOf(state));
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("other");
      state.stored = { slot: 1, at: later(-1) };
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("you");
      state.stored = { slot: null, at: later(-1) };
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("equal");
      expect(loadIncomeComparisonFacts).not.toHaveBeenCalled();
    });

    it("a viewer in slot 2 reads the stored answer from their own side, and stores their slot", async () => {
      salaries(80_000, 70_000);
      // The viewer holds slot 2: a stored slot 2 is theirs, slot 1 the other member's.
      const state = householdState(true, true, { slot: 2, at: later(-1) }, 2);
      const { service } = serviceWith(householdOf(state));
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("you");
      state.stored = { slot: 1, at: later(-1) };
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("other");
      expect(loadIncomeComparisonFacts).not.toHaveBeenCalled();
      // Nothing fresh stored: worked out now, the viewer's 80,000 beats 70,000, so slot 2 is stored.
      state.stored = { slot: null, at: null };
      expect((await service.childBenefitCharge(VIEWER, CB_NOW)).higherIncome).toBe("you");
      expect(state.stored).toEqual({ slot: 2, at: CB_NOW });
    });

    it("a stored answer keeps the tax year it was worked out in", async () => {
      salaries(80_000, 70_000);
      // Worked out on 1 April 2026 (2025/26), read on 20 April 2026 (2026/27), 19 days later.
      const at = new Date("2026-04-01T12:00:00Z");
      const state = householdState(true, true, { slot: 1, at });
      const { service } = serviceWith(householdOf(state));
      expect(await service.childBenefitCharge(VIEWER, new Date("2026-04-20T12:00:00Z"))).toEqual({
        higherIncome: "you",
        taxYear: "2025/26",
      });
    });

    it("switching off and on again keeps the stored answer", async () => {
      const state = householdState(true, true);
      const { service } = serviceWith(householdOf(state));
      salaries(80_000, 70_000);
      await service.childBenefitCharge(VIEWER, CB_NOW);
      salaries(60_000, 70_000);
      for (const who of [VIEWER, OTHER]) {
        await service.updateIncomeComparisonSharing(who, false);
        expect(await service.childBenefitCharge(VIEWER, later(1))).toEqual({
          higherIncome: null,
          taxYear: "2026/27",
        });
        await service.updateIncomeComparisonSharing(who, true);
        expect((await service.childBenefitCharge(VIEWER, later(2))).higherIncome).toBe("you");
      }
      expect(state.stored).toEqual({ slot: 1, at: CB_NOW });
    });

    it("a null answer (a missing salary) stores nothing, fresh or after an old answer", async () => {
      for (const stored of [
        { slot: null, at: null },
        { slot: 2, at: later(-31) },
      ]) {
        salaries(null, 70_000);
        const state = householdState(true, true, stored);
        const { service, query } = serviceWith(householdOf(state));
        expect(await service.childBenefitCharge(VIEWER, CB_NOW)).toEqual({
          higherIncome: null,
          taxYear: "2026/27",
        });
        expect(state.stored).toEqual(stored);
        expect(sqlOf(query).some((sql) => sql.includes(`UPDATE "households"`))).toBe(false);
      }
    });

    it("with either switch off: null even with a fresh stored answer, and nothing written", async () => {
      const state = householdState(true, false, { slot: 1, at: later(-1) });
      const { service, query } = serviceWith(householdOf(state));
      expect(await service.childBenefitCharge(VIEWER, CB_NOW)).toEqual({
        higherIncome: null,
        taxYear: "2026/27",
      });
      expect(sqlOf(query).some((sql) => /^\s*UPDATE/.test(sql))).toBe(false);
    });
  });
});

/** In a household; `owned` is whether the line is the caller's own spending line. */
const withLine =
  (owned: boolean): Handler =>
  (sql) => {
    if (sql.includes("FOR KEY SHARE OF h")) {
      return [{ id: HOUSEHOLD }];
    }
    return sql.includes(`"household_shared_budget_entries"`) ? [{ owned }] : [];
  };

/** In a household, and the insert fails with `error`. */
const failing =
  (error: Error): Handler =>
  (sql) => {
    if (sql.includes(`"household_shared_budget_entries"`)) {
      throw error;
    }
    return sql.includes("FOR KEY SHARE OF h") ? [{ id: HOUSEHOLD }] : [];
  };

const budgetMembers: Handler = (sql) => {
  if (sql.includes(`h."id" AS "household_id"`)) {
    return [{ household_id: HOUSEHOLD }];
  }
  if (sql.includes(`m."shares_housing_line"`)) {
    return [
      { user_id: VIEWER, shares_housing_line: false },
      { user_id: OTHER, shares_housing_line: true },
    ];
  }
  return [];
};

describe("HouseholdService the shared budget (E34 C5)", () => {
  const LINE = "44444444-4444-4444-8444-444444444444";
  const NOW = new Date("2026-12-22T12:00:00Z");
  const saved = process.env.HOUSEHOLD_ENABLED;
  beforeEach(() => {
    process.env.HOUSEHOLD_ENABLED = "true";
    vi.mocked(readHouseholdBudget).mockReset();
    vi.mocked(householdBudgetIn).mockReset();
  });
  afterEach(() => {
    if (saved === undefined) {
      delete process.env.HOUSEHOLD_ENABLED;
    } else {
      process.env.HOUSEHOLD_ENABLED = saved;
    }
  });

  describe("updateSharedBudgetLine", () => {
    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(withLine(true));
      const error = await caught(service.updateSharedBudgetLine(VIEWER, LINE, true));
      expect(describeException(error)).toMatchObject({ status: 404, code: "not_found" });
      expect(query).not.toHaveBeenCalled();
    });

    it("shares the caller's own spending line: the insert checks owner, income and membership", async () => {
      const { service, query } = serviceWith(withLine(true));
      await expect(service.updateSharedBudgetLine(VIEWER, LINE, true)).resolves.toEqual({
        line: LINE,
        shared: true,
      });
      const sqls = sqlOf(query);
      expect(sqls[0]).toContain("pg_advisory_xact_lock_shared");
      expect(sqls[1]).toContain("pg_advisory_xact_lock($1");
      expect(sqls[2]).toContain("FOR KEY SHARE OF h");
      const write = query.mock.calls[3] ?? ["", []];
      expect(write[1]).toEqual([VIEWER, LINE, HOUSEHOLD]);
      expect(write[0]).toContain(
        `WHERE b."id" = $2 AND b."user_id" = $1 AND b."is_income" = false`,
      );
      // The housing line has its own switch, and the line is held while its share is written.
      expect(write[0]).toContain(
        `AND b."link_kind" IS DISTINCT FROM 'housing'\n    FOR SHARE OF b`,
      );
      expect(write[0]).toContain(`v."user_id" = own."user_id" AND v."household_id" = $3`);
      expect(sqls).toHaveLength(4);
    });

    it("stops sharing: deletes only the caller's own share", async () => {
      const { service, query } = serviceWith(withLine(true));
      await expect(service.updateSharedBudgetLine(VIEWER, LINE, false)).resolves.toEqual({
        line: LINE,
        shared: false,
      });
      const write = query.mock.calls[3] ?? ["", []];
      expect(write[1]).toEqual([VIEWER, LINE]);
      expect(write[0]).toContain(`s."budget_entry_id" = $2 AND s."user_id" = $1`);
      expect(write[0]).not.toContain("INSERT");
    });

    it("the added housing line is kept on the caller's own member row", async () => {
      for (const shared of [true, false]) {
        const { service, query } = serviceWith(withLine(false));
        await expect(service.updateSharedBudgetLine(VIEWER, "housing", shared)).resolves.toEqual({
          line: "housing",
          shared,
        });
        const write = query.mock.calls[3] ?? ["", []];
        expect(write[0]).toContain(`SET "shares_housing_line" = $3`);
        expect(write[0]).toContain(`WHERE "user_id" = $1 AND "household_id" = $2`);
        expect(write[1]).toEqual([VIEWER, HOUSEHOLD, shared]);
        expect(query).toHaveBeenCalledTimes(4);
      }
    });

    it("a line that is not the caller's to share and a malformed one get the same 404", async () => {
      for (const shared of [true, false]) {
        const { service } = serviceWith(withLine(false));
        const refused = await caught(service.updateSharedBudgetLine(VIEWER, LINE, shared));
        expect(describeException(refused)).toEqual({
          status: 404,
          code: "not_found",
          message: "Budget line not found",
        });
        const { service: other, query } = serviceWith(withLine(true));
        const malformed = await caught(other.updateSharedBudgetLine(VIEWER, "income", shared));
        expect(describeException(malformed)).toEqual(describeException(refused));
        expect(query).not.toHaveBeenCalled();
      }
    });

    it("a `shared` that is not a boolean is a 400 before any query, never an unshare", async () => {
      for (const shared of ["false", undefined, null, 0]) {
        const { service, query } = serviceWith(withLine(true));
        const error = await caught(service.updateSharedBudgetLine(VIEWER, LINE, shared));
        expect(describeException(error)).toMatchObject({ status: 400, code: "validation_failed" });
        expect(query).not.toHaveBeenCalled();
      }
    });

    it("in no household: household_not_found, and nothing is written, housing line or not", async () => {
      for (const line of [LINE, "housing"]) {
        const { service, query } = serviceWith(() => []);
        const error = await caught(service.updateSharedBudgetLine(VIEWER, line, true));
        expect(describeException(error)).toMatchObject({
          status: 404,
          code: "household_not_found",
        });
        expect(query).toHaveBeenCalledTimes(3);
      }
    });

    it("a line deleted between the check and the insert is the same 404; other errors show", async () => {
      const gone = serviceWith(failing(Object.assign(new Error("fk"), { code: "23503" })));
      expect(
        describeException(await caught(gone.service.updateSharedBudgetLine(VIEWER, LINE, true))),
      ).toMatchObject({ status: 404, message: "Budget line not found" });
      const boom = new Error("boom");
      await expect(
        serviceWith(failing(boom)).service.updateSharedBudgetLine(VIEWER, LINE, true),
      ).rejects.toBe(boom);
    });
  });

  describe("budget", () => {
    /** The caller's one line, shared, with nothing to convert. */
    const OWN_GYM: Awaited<ReturnType<typeof readHouseholdBudget>> = {
      members: [],
      viewerCurrency: "GBP",
      kept: ["GBP"],
      yours: [
        {
          line: LINE,
          name: "Gym",
          category: "bills",
          joint: false,
          monthly: 40,
          ended: false,
          row: null,
          keptIn: ["GBP"],
          currency: "GBP",
          severalCurrencies: false,
          shared: true,
        },
      ],
    };

    it("with the switch off, refuses before any query", async () => {
      delete process.env.HOUSEHOLD_ENABLED;
      const { service, query } = serviceWith(budgetMembers);
      expect(describeException(await caught(service.budget(VIEWER, NOW)))).toMatchObject({
        status: 404,
        code: "not_found",
      });
      expect(query).not.toHaveBeenCalled();
    });

    it("in no household: 404 household_not_found, and no one's rows are read", async () => {
      const { service } = serviceWith(() => []);
      expect(describeException(await caught(service.budget(VIEWER, NOW)))).toMatchObject({
        status: 404,
        code: "household_not_found",
      });
      expect(readHouseholdBudget).not.toHaveBeenCalled();
    });

    it("sends the other member's line with no id, and the caller's own lines with their switches", async () => {
      vi.mocked(readHouseholdBudget).mockResolvedValue(OWN_GYM);
      vi.mocked(householdBudgetIn).mockReturnValue({
        lines: [
          {
            addedBy: "you",
            line: LINE,
            name: "Gym",
            category: "bills",
            joint: false,
            monthly: 40,
            original: null,
          },
          {
            addedBy: "other",
            line: "housing",
            name: "Rent",
            category: "housing",
            joint: false,
            monthly: 900,
            original: null,
          },
        ],
        categories: [
          { category: "housing", monthly: 900 },
          { category: "bills", monthly: 40 },
        ],
        totalMonthly: 940,
        countsJointLines: false,
        breathingRoom: null,
        breathingRoomMissing: "savings",
      });
      const { service, dataSource, query } = serviceWith(budgetMembers);
      const body = await service.budget(VIEWER, NOW);
      expect(vi.mocked(dataSource.transaction).mock.calls[0]?.[0]).toBe("REPEATABLE READ");
      // It runs outside the write fence, so it must not be able to write (signed exemption).
      expect(sqlOf(query)[0]).toBe("SET TRANSACTION READ ONLY");
      expect(HouseholdBudgetResponse.parse(body)).toEqual(body);
      expect(body.lines.map((l) => [l.addedBy, l.line])).toEqual([
        ["you", LINE],
        ["other", null],
      ]);
      expect(body.yours).toEqual([
        {
          line: LINE,
          name: "Gym",
          category: "bills",
          joint: false,
          monthly: 40,
          currency: "GBP",
          severalCurrencies: false,
          shared: true,
        },
      ]);
      expect(vi.mocked(readHouseholdBudget).mock.calls).toEqual([
        [
          dataSource.manager,
          [
            { userId: VIEWER, addedBy: "you", lines: new Set(), accountIds: new Set() },
            { userId: OTHER, addedBy: "other", lines: new Set(["housing"]), accountIds: new Set() },
          ],
          NOW,
        ],
      ]);
    });
  });
});
