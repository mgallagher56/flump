import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hashInviteToken, newInviteToken } from "../../common/invite-token";
import type { FeatureStatesService } from "../../features/feature-states.service";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { AccountDeletionService } from "../privacy/account-deletion.service";
import { HouseholdService } from "./household.service";

const HOUSEHOLD = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const VIEWER = "user_a";
const INVITER = "user_z";
const NOW = new Date("2026-12-21T12:00:00.000Z");
const TOKEN = newInviteToken();

type Rows = Array<object | null>;
type Answer = Rows | ((params: Array<unknown>) => Rows | Promise<Rows>);

const IS_MEMBER = `SELECT 1 FROM "household_members"`;
const FIND = `SELECT "inviter_user_id" FROM "household_invitations" WHERE`;
const USABLE = `AND "expires_at" > now() AND "inviter_user_id" <> $2`;
const NEW_HOUSEHOLD = `INSERT INTO "households"`;
const NEW_LINK = `INSERT INTO "household_invitations"`;
const HOLD = "FOR KEY SHARE OF h";
const WRITE_ACCOUNT = `"household_shared_accounts"`;
const WRITE_LINE = `"household_shared_budget_entries"`;
const STORED = "FOR NO KEY UPDATE OF h";
const MEMBER = {
  household_id: HOUSEHOLD,
  shares_retirement_estimate: false,
  shares_income_comparison: false,
};
const BAD: Rows = [null];

const serviceWith = (answers: Record<string, Answer>, erased: ReadonlyArray<string> = []) => {
  const query = vi.fn(async (sql: string, params: Array<unknown> = []): Promise<Rows> => {
    const found = Object.entries(answers).find(([part]) => sql.includes(part))?.[1] ?? [];
    return typeof found === "function" ? found(params) : found;
  });
  const trail = { insert: async () => undefined };
  const manager = { query, getRepository: () => trail };
  const dataSource: DataSource = Object.assign(Object.create(null), {
    ...manager,
    manager,
    transaction: <T>(work: (m: typeof manager) => Promise<T>) => work(manager),
  });
  const isErasedForWrite = vi.fn(async (userId: string) => erased.includes(userId));
  const deletion: AccountDeletionService = Object.assign(Object.create(null), { isErasedForWrite });
  const rates: ExchangeRatesService = Object.create(null);
  const features: FeatureStatesService = Object.create(null);
  const ran = (part: string) => query.mock.calls.filter(([sql]) => sql.includes(part));
  return {
    service: new HouseholdService(dataSource, deletion, rates, features),
    query,
    isErasedForWrite,
    ran,
    locks: () => ran("pg_advisory_xact_lock").map(([, params]) => params?.at(-1)),
  };
};
type Service = HouseholdService;

const accepting = (answers: Record<string, Answer> = {}): Record<string, Answer> => ({
  [FIND]: [{ inviter_user_id: INVITER }],
  [USABLE]: [{ inviter_user_id: INVITER }],
  [NEW_HOUSEHOLD]: [{ id: HOUSEHOLD }],
  ...answers,
});
const rejectingWith = (error: unknown) => vi.fn<() => Promise<Rows>>().mockRejectedValue(error);

const refusal = (statusCode: number, error: string, message: string) => ({
  status: statusCode,
  response: { statusCode, error, message },
});
const UNUSABLE = refusal(410, "invite_unusable", "This invitation link cannot be used.");
const ALREADY = refusal(409, "already_in_household", "You are already in a household.");
const NOT_IN_ONE = refusal(404, "household_not_found", "You are not in a household.");

describe("household rules", () => {
  beforeEach(() => {
    vi.stubEnv("HOUSEHOLD_ENABLED", "true");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each<[string, Record<string, Answer>, (s: Service) => Promise<object>]>([
    ["household.is-member", { [IS_MEMBER]: BAD }, (s) => s.createInvitation(VIEWER)],
    [
      "household.get.member",
      { [`SELECT "household_id", "shares_retirement_estimate"`]: BAD },
      (s) => s.get(VIEWER),
    ],
    ["household.get.invitation", { [`SELECT "expires_at"`]: BAD }, (s) => s.get(VIEWER)],
    [
      "household.get.with-name",
      {
        [`SELECT "household_id", "shares_retirement_estimate"`]: [MEMBER],
        [`p."first_name"`]: BAD,
      },
      (s) => s.get(VIEWER),
    ],
    [
      "household.get.shared-accounts",
      { [`SELECT "household_id", "shares_retirement_estimate"`]: [MEMBER], [WRITE_ACCOUNT]: BAD },
      (s) => s.get(VIEWER),
    ],
    ["household.create-invitation", { [NEW_LINK]: BAD }, (s) => s.createInvitation(VIEWER)],
    ["household.usable-inviter", { [USABLE]: BAD }, (s) => s.previewInvitation(VIEWER, TOKEN)],
    ["household.accept.find", accepting({ [FIND]: BAD }), (s) => s.acceptInvitation(VIEWER, TOKEN)],
    [
      "household.accept.claim",
      accepting({ [USABLE]: BAD }),
      (s) => s.acceptInvitation(VIEWER, TOKEN),
    ],
    [
      "household.accept.create",
      accepting({ [NEW_HOUSEHOLD]: BAD }),
      (s) => s.acceptInvitation(VIEWER, TOKEN),
    ],
    [
      "household.shared-accounts.household",
      { [HOLD]: BAD },
      (s) => s.updateSharedAccount(VIEWER, ITEM, true),
    ],
    [
      "household.shared-accounts.write",
      { [HOLD]: [{ id: HOUSEHOLD }], [WRITE_ACCOUNT]: BAD },
      (s) => s.updateSharedAccount(VIEWER, ITEM, true),
    ],
    [
      "household.retirement-sharing",
      { [`SET "shares_retirement_estimate"`]: BAD },
      (s) => s.updateRetirementSharing(VIEWER, true),
    ],
    [
      "household.retirement-target",
      { [`SET "retirement_target_yearly_gbp"`]: BAD },
      (s) => s.updateRetirementTarget(VIEWER, 100),
    ],
    [
      "household.income-comparison-sharing",
      { [`SET "shares_income_comparison"`]: BAD },
      (s) => s.updateIncomeComparisonSharing(VIEWER, true),
    ],
    [
      "household.income-comparison.stored",
      { [STORED]: BAD },
      (s) => s.childBenefitCharge(VIEWER, NOW),
    ],
    [
      "household.shared-budget-lines.household",
      { [HOLD]: BAD },
      (s) => s.updateSharedBudgetLine(VIEWER, ITEM, true),
    ],
    [
      "household.shared-budget-lines.write",
      { [HOLD]: [{ id: HOUSEHOLD }], [WRITE_LINE]: BAD },
      (s) => s.updateSharedBudgetLine(VIEWER, ITEM, true),
    ],
  ])("a row that %s cannot read is an error that names the query", async (label, answers, act) => {
    await expect(act(serviceWith(answers).service)).rejects.toMatchObject({
      name: "RowShapeError",
      label,
      paths: ["[0]"],
    });
  });

  it.each<[string, (s: Service) => Promise<object>]>([
    ["reading", (s) => s.get(VIEWER)],
    ["making a link", (s) => s.createInvitation(VIEWER)],
    ["cancelling a link", (s) => s.cancelInvitation(VIEWER)],
    ["previewing", (s) => s.previewInvitation(VIEWER, TOKEN)],
    ["joining", (s) => s.acceptInvitation(VIEWER, TOKEN)],
    ["leaving", (s) => s.leave(VIEWER)],
    ["sharing an account", (s) => s.updateSharedAccount(VIEWER, ITEM, true)],
    ["setting the target", (s) => s.updateRetirementTarget(VIEWER, 100)],
    ["sharing a budget line", (s) => s.updateSharedBudgetLine(VIEWER, ITEM, true)],
  ])("%s with the switch off is an unknown route and reads nothing", async (_name, act) => {
    vi.stubEnv("HOUSEHOLD_ENABLED", "false");
    const { service, query } = serviceWith({});
    await expect(act(service)).rejects.toMatchObject({
      status: 404,
      response: { statusCode: 404, error: "Not Found", message: "Not found" },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it.each<[string, string, (s: Service) => Promise<object>]>([
    ["account choice", "body.shared", (s) => s.updateSharedAccount(VIEWER, ITEM, "true")],
    ["budget line choice", "body.shared", (s) => s.updateSharedBudgetLine(VIEWER, ITEM, "true")],
    ["retirement choice", "body.shares", (s) => s.updateRetirementSharing(VIEWER, "true")],
    ["income choice", "body.shares", (s) => s.updateIncomeComparisonSharing(VIEWER, "true")],
    ["target", "body.yearlyGbp", (s) => s.updateRetirementTarget(VIEWER, "100")],
  ])("a wrong %s is refused in full, naming %s", async (_name, path, act) => {
    const { service, query } = serviceWith({});
    await expect(act(service)).rejects.toMatchObject({
      status: 400,
      response: {
        code: "validation_failed",
        message: "Request failed validation",
        issues: [{ path }],
      },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it.each<[string, (s: Service) => Promise<object>]>([
    ["making a link", (s) => s.createInvitation(VIEWER)],
    ["cancelling a link", (s) => s.cancelInvitation(VIEWER)],
    ["leaving", (s) => s.leave(VIEWER)],
  ])("%s holds the caller's data, then their household state", async (_name, act) => {
    const { service, locks } = serviceWith({ [NEW_LINK]: [{ expires_at: NOW }] });
    await act(service);
    expect(locks()).toEqual([`user-data:${VIEWER}`, VIEWER]);
  });

  it.each([
    [VIEWER, INVITER],
    [INVITER, VIEWER],
  ])("%s joining %s holds both people in one order, whoever invited", async (caller, inviter) => {
    const { service, locks } = serviceWith(
      accepting({
        [FIND]: [{ inviter_user_id: inviter }],
        [USABLE]: [{ inviter_user_id: inviter }],
      }),
    );
    await expect(service.acceptInvitation(caller, TOKEN)).resolves.toEqual({ status: "joined" });
    expect(locks()).toEqual([`user-data:${VIEWER}`, `user-data:${INVITER}`, VIEWER, INVITER]);
  });

  it("a link or a household the database gives no row for is an error, not a success", async () => {
    await expect(serviceWith({}).service.createInvitation(VIEWER)).rejects.toThrow(
      "household invitation insert returned no row",
    );
    const { service, ran } = serviceWith(accepting({ [NEW_HOUSEHOLD]: [] }));
    await expect(service.acceptInvitation(VIEWER, TOKEN)).rejects.toThrow(
      "household insert returned no row",
    );
    expect(ran(`INSERT INTO "household_members"`)).toEqual([]);
  });

  it("a malformed link is refused before it is looked up", async () => {
    for (const token of [undefined, "", `${TOKEN}a`]) {
      const { service, ran } = serviceWith(accepting());
      await expect(service.previewInvitation(VIEWER, token)).rejects.toMatchObject(UNUSABLE);
      await expect(service.acceptInvitation(VIEWER, token)).rejects.toMatchObject(UNUSABLE);
      expect(ran(`"household_invitations"`)).toEqual([]);
    }
  });

  it("previewing an unknown link looks nobody up", async () => {
    const { service, isErasedForWrite, ran } = serviceWith({});
    await expect(service.previewInvitation(VIEWER, TOKEN)).rejects.toMatchObject(UNUSABLE);
    expect(isErasedForWrite).not.toHaveBeenCalled();
    expect(ran(IS_MEMBER)).toHaveLength(1);
  });

  it.each<[string, Rows]>([
    ["unknown", []],
    ["the caller's own", [{ inviter_user_id: VIEWER }]],
  ])("a link that is %s is refused before anybody is held", async (_name, found) => {
    const { service, locks, ran } = serviceWith(accepting({ [FIND]: found }));
    await expect(service.acceptInvitation(VIEWER, TOKEN)).rejects.toMatchObject(UNUSABLE);
    expect(ran(FIND)).toEqual([[expect.any(String), [hashInviteToken(TOKEN)]]]);
    expect(locks()).toEqual([]);
  });

  it.each<[string, Rows]>([
    ["taken by somebody else", []],
    ["replaced by another person's", [{ inviter_user_id: "user_m" }]],
  ])("a link %s while joining waits is refused, with no household", async (_name, claimed) => {
    const { service, ran } = serviceWith(accepting({ [USABLE]: claimed }));
    await expect(service.acceptInvitation(VIEWER, TOKEN)).rejects.toMatchObject(UNUSABLE);
    expect(ran(NEW_HOUSEHOLD)).toEqual([]);
  });

  it("an inviter erased or in a household by then is refused, with no household", async () => {
    const erased = serviceWith(accepting(), [INVITER]);
    const taken = serviceWith(
      accepting({ [IS_MEMBER]: ([userId]) => (userId === INVITER ? [{}] : []) }),
    );
    for (const { service, ran } of [erased, taken]) {
      await expect(service.acceptInvitation(VIEWER, TOKEN)).rejects.toMatchObject(UNUSABLE);
      expect(ran(NEW_HOUSEHOLD)).toEqual([]);
    }
  });

  it("a caller who joined another household while waiting is told so", async () => {
    const isMember = vi.fn<() => Rows>().mockReturnValueOnce([]).mockReturnValue([{}]);
    const { service, ran } = serviceWith(accepting({ [IS_MEMBER]: isMember }));
    await expect(service.acceptInvitation(VIEWER, TOKEN)).rejects.toMatchObject(ALREADY);
    expect(ran(USABLE)).toEqual([]);
  });

  it.each([
    ["the error's own code", { code: "23505" }],
    ["the driver's code", { driverError: { code: "23505" } }],
  ])("two joins at once, told by %s, are a refusal", async (_name, fields) => {
    const clash = rejectingWith(Object.assign(new Error("duplicate"), fields));
    const unusable = serviceWith(accepting({ [NEW_HOUSEHOLD]: clash }));
    await expect(unusable.service.acceptInvitation(VIEWER, TOKEN)).rejects.toMatchObject(UNUSABLE);

    const isMember = vi
      .fn<(params: Array<unknown>) => Rows>()
      .mockReturnValueOnce([])
      .mockReturnValueOnce([])
      .mockReturnValueOnce([])
      .mockReturnValue([{}]);
    const joined = serviceWith(accepting({ [NEW_HOUSEHOLD]: clash, [IS_MEMBER]: isMember }));
    await expect(joined.service.acceptInvitation(VIEWER, TOKEN)).rejects.toMatchObject(ALREADY);
  });

  it.each([
    ["another code", Object.assign(new Error("deadlock"), { code: "40P01" })],
    ["another driver code", Object.assign(new Error("x"), { driverError: { code: "40P01" } })],
    ["no code", new Error("boom")],
    ["null", null],
    ["undefined", undefined],
    ["a text", "23505"],
  ])("a failure with %s reaches the caller as it is", async (_name, error) => {
    const { service } = serviceWith({
      ...accepting({ [NEW_HOUSEHOLD]: rejectingWith(error) }),
      [HOLD]: rejectingWith(error),
    });
    await expect(service.acceptInvitation(VIEWER, TOKEN)).rejects.toBe(error);
    await expect(service.updateSharedAccount(VIEWER, ITEM, true)).rejects.toBe(error);
    await expect(service.updateSharedBudgetLine(VIEWER, ITEM, true)).rejects.toBe(error);
  });

  it("a write that answers with no row counts as not the caller's", async () => {
    const { service } = serviceWith({ [HOLD]: [{ id: HOUSEHOLD }] });
    for (const shared of [true, false]) {
      await expect(service.updateSharedAccount(VIEWER, ITEM, shared)).rejects.toMatchObject({
        status: 404,
        message: "Account not found",
      });
      await expect(service.updateSharedBudgetLine(VIEWER, ITEM, shared)).rejects.toMatchObject({
        status: 404,
        message: "Budget line not found",
      });
    }
  });

  it("a household that closed or changed between two reads gives no income answer", async () => {
    const stored = {
      id: HOUSEHOLD,
      income_comparison_higher_slot: 1,
      income_comparison_worked_out_at: NOW,
    };
    const sharer = {
      household_id: "33333333-3333-4333-8333-333333333333",
      shares_income_comparison: true,
      country: null,
    };
    const moved = [
      { ...sharer, user_id: VIEWER, slot: 1 },
      { ...sharer, user_id: INVITER, slot: 2 },
    ];
    for (const [held, sources] of [
      [[stored], []],
      [[stored], moved],
      [[], moved],
    ]) {
      const { service } = serviceWith({
        [STORED]: held ?? [],
        "FOR SHARE OF m": sources ?? [],
      });
      await expect(service.childBenefitCharge(VIEWER, NOW)).rejects.toMatchObject(NOT_IN_ONE);
    }
  });
});
