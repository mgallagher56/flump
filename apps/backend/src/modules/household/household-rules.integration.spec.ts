import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { DataSource } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { hashInviteToken } from "../../common/invite-token";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { Account } from "../../entities/account.entity";
import { AuditEvent } from "../../entities/audit-event.entity";
import { HouseholdInvitation } from "../../entities/household-invitation.entity";
import { HouseholdMember } from "../../entities/household-member.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { FLUMP_SWITCHES } from "../../product/feature-flags";
import { encryptName } from "../../security/name-cipher";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { AccountDeletionService } from "../privacy/account-deletion.service";
import { isErasedIn } from "../privacy/erased-in";
import { resolveTombstoneKey, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { HouseholdService } from "./household.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "household-rules", String(Date.now())].join("_");
const PARTNER = `${PERSON}_partner`;
const THIRD = `${PERSON}_third`;
const HOUR = 3_600_000;
const PAID: Partial<UserProfile> = {
  employmentType: "employed",
  pensionPercent: 0,
  isSalarySacrifice: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
};
const NOW = new Date("2026-12-21T12:00:00.000Z");

const refusal = (statusCode: number, error: string, message: string) => ({
  status: statusCode,
  response: { statusCode, error, message },
});
const UNUSABLE = refusal(410, "invite_unusable", "This invitation link cannot be used.");
const ALREADY = refusal(409, "already_in_household", "You are already in a household.");
const NOT_IN_ONE = refusal(404, "household_not_found", "You are not in a household.");

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "household answers and refusals (real Postgres)",
  () => {
    let ds: DataSource;
    let service: HouseholdService;
    let earlierEvents = 0;

    const members = () => ds.getRepository(HouseholdMember);
    const invitations = () => ds.getRepository(HouseholdInvitation);
    const trail = () =>
      ds.query(`SELECT "user_id", "action" FROM "audit_events" ORDER BY "created_at" OFFSET $1`, [
        earlierEvents,
      ]);
    const profile = (userId: string, fields: Partial<UserProfile>) =>
      ds.getRepository(UserProfile).insert({ userId, ...fields });
    const joinUp = async (inviter = PERSON, joiner = PARTNER) => {
      const { token } = await service.createInvitation(inviter);
      await service.acceptInvitation(joiner, token);
    };
    const addMonth = (accountId: string, userId: string, on: number, value: number) =>
      ds.query(
        `INSERT INTO "account_details" ("account_id", "user_id", "year", "month", "value", "as_of_date", "source")
         VALUES ($1, $2, 2026, $3, $4, make_date(2026, $3, 28), 'manual')`,
        [accountId, userId, on, value],
      );

    const share = async (userId: string, fields: Partial<Account>) => {
      const accounts = ds.getRepository(Account);
      const { id } = await accounts.save(
        accounts.create({ userId, name: "Bills", type: "Current", balance: 0, ...fields }),
      );
      await service.updateSharedAccount(userId, id, true);
      return id;
    };
    const erase = async (userId: string) => {
      const key = must(resolveTombstoneKey(process.env).key, "tombstone key");
      await ds.getRepository(AccountDeletionTombstone).insert({
        subjectHash: tombstoneSubjectHash(key, userId),
        deletedAt: NOW,
        identityDeletedAt: null,
        expiresAt: new Date("2028-12-21T12:00:00.000Z"),
      });
    };

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      const deletion: AccountDeletionService = Object.assign(Object.create(null), {
        isErasedForWrite: (userId: string, m: DataSource["manager"]) => isErasedIn(m, userId),
      });
      const rates: ExchangeRatesService = Object.create(null);
      service = new HouseholdService(
        ds,
        deletion,
        rates,
        new FeatureStatesService(ds, FLUMP_SWITCHES),
      );
    });

    beforeEach(async () => {
      vi.stubEnv("HOUSEHOLD_ENABLED", "true");
      await ds.query(
        `TRUNCATE "households", "household_invitations", "accounts", "user_profiles",
                  "account_deletion_tombstones" CASCADE`,
      );
      earlierEvents = await ds.getRepository(AuditEvent).count();
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    it("gives each person their own switches, accounts in id order and the other's name", async () => {
      await profile(PERSON, { firstName: "Ada" });
      await profile(PARTNER, { firstName: " Grace " });
      await joinUp();
      await expect(service.get(PERSON)).resolves.toEqual({
        household: {
          sharesJointSummary: false,
          withName: "Grace",
          sharesRetirementEstimate: false,
          sharesIncomeComparison: false,
          currenciesDiffer: false,
          sharedAccountIds: [],
          pastBalancesAccountIds: [],
        },
        invitation: null,
      });

      const [low, mid, high] = [randomUUID(), randomUUID(), randomUUID()].sort();
      await share(PERSON, { id: high });
      await share(PERSON, { id: low });
      await share(PERSON, { id: mid });
      const theirs = await share(PARTNER, {});
      await service.updateRetirementSharing(PERSON, true);
      await service.updateIncomeComparisonSharing(PARTNER, true);
      expect((await service.get(PERSON)).household).toEqual({
        sharesJointSummary: false,
        withName: "Grace",
        sharesRetirementEstimate: true,
        sharesIncomeComparison: false,
        currenciesDiffer: false,
        sharedAccountIds: [low, mid, high],
        pastBalancesAccountIds: [],
      });
      expect((await service.get(PARTNER)).household).toEqual({
        sharesJointSummary: false,
        withName: "Ada",
        sharesRetirementEstimate: false,
        sharesIncomeComparison: true,
        currenciesDiffer: false,
        sharedAccountIds: [theirs],
        pastBalancesAccountIds: [],
      });
    });

    it("shows a partner's encrypted first name decrypted, never the ciphertext (E36 H4)", async () => {
      // Low entropy on purpose, built at runtime: a test key must not look like a real secret.
      vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
      vi.stubEnv("NAME_ENCRYPTION_KEY", "n".repeat(40));
      vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
      await profile(PERSON, { firstName: "Ada" });
      // Written as the subscriber stores it: encrypted under the partner's own profile row.
      const id = randomUUID();
      const stored = encryptName("user_profiles", "first_name", id, " Grace ");
      await ds.query(
        `INSERT INTO "user_profiles" ("id", "user_id", "first_name") VALUES ($1, $2, $3)`,
        [id, PARTNER, stored],
      );
      await joinUp();
      expect(stored).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
      expect((await service.get(PERSON)).household?.withName).toBe("Grace");
    });

    it("a partner with no profile has no name", async () => {
      await joinUp();
      expect((await service.get(PERSON)).household?.withName).toBeNull();
    });

    it("a new link lasts 48 hours, replaces the last one and goes when cancelled", async () => {
      const before = Date.now();
      const first = await service.createInvitation(PERSON);
      const second = await service.createInvitation(PERSON);
      const expires = Date.parse(second.expiresAt);
      expect(expires).toBeGreaterThanOrEqual(before + 48 * HOUR - 1000);
      expect(expires).toBeLessThanOrEqual(Date.now() + 48 * HOUR + 1000);
      expect((await invitations().find()).map((row) => row.tokenHash)).toEqual([
        hashInviteToken(second.token),
      ]);
      await expect(service.get(PERSON)).resolves.toEqual({
        household: null,
        invitation: { expiresAt: second.expiresAt },
      });
      await expect(service.previewInvitation(PARTNER, first.token)).rejects.toMatchObject(UNUSABLE);
      await expect(service.previewInvitation(PARTNER, second.token)).resolves.toEqual({
        shares: [],
      });
      await expect(service.cancelInvitation(PERSON)).resolves.toEqual({ success: true });
      await expect(service.get(PERSON)).resolves.toEqual({ household: null, invitation: null });
    });

    it("joining puts the inviter first, ends the joiner's own link and is on their trail only", async () => {
      await service.createInvitation(PARTNER);
      const { token } = await service.createInvitation(PERSON);
      await expect(service.acceptInvitation(PARTNER, token)).resolves.toEqual({ status: "joined" });
      expect(
        (await members().find({ order: { slot: "ASC" } })).map((m) => [m.userId, m.slot]),
      ).toEqual([
        [PERSON, 1],
        [PARTNER, 2],
      ]);
      expect(await invitations().count()).toBe(0);
      expect(await trail()).toEqual([{ user_id: PARTNER, action: "household.joined" }]);
    });

    it("somebody already in a household can neither make, preview nor use a link", async () => {
      await joinUp();
      const { token } = await service.createInvitation(THIRD);
      await expect(service.createInvitation(PERSON)).rejects.toMatchObject(ALREADY);
      await expect(service.previewInvitation(PERSON, token)).rejects.toMatchObject(ALREADY);
      await expect(service.acceptInvitation(PERSON, token)).rejects.toMatchObject(ALREADY);
      expect((await invitations().find()).map((row) => row.inviterUserId)).toEqual([THIRD]);
      expect(await members().count()).toBe(2);
    });

    it.each<[string, (token: string) => Promise<void>]>([
      [
        "expired",
        async () => {
          await invitations().update(
            { inviterUserId: PERSON },
            { expiresAt: new Date(Date.now() - 1000) },
          );
        },
      ],
      ["whose inviter was erased", () => erase(PERSON)],
      [
        "whose inviter has joined somebody else",
        async (token) => {
          await joinUp(THIRD, PERSON);
          await invitations().insert({
            inviterUserId: PERSON,
            tokenHash: hashInviteToken(token),
            expiresAt: new Date(Date.now() + HOUR),
          });
        },
      ],
    ])("a link %s is refused twice over and stays unused", async (_name, spoil) => {
      const { token } = await service.createInvitation(PERSON);
      await spoil(token);
      const before = await members().count();
      await expect(service.previewInvitation(PARTNER, token)).rejects.toMatchObject(UNUSABLE);
      await expect(service.acceptInvitation(PARTNER, token)).rejects.toMatchObject(UNUSABLE);
      expect(await members().count()).toBe(before);
      expect(await invitations().countBy({ tokenHash: hashInviteToken(token) })).toBe(1);
      expect(await members().countBy({ userId: PARTNER })).toBe(0);
    });

    it("leaving is recorded only when there was a household to leave", async () => {
      await expect(service.leave(PERSON)).resolves.toEqual({ success: true });
      expect(await trail()).toEqual([]);
      await joinUp();
      await expect(service.leave(PERSON)).resolves.toEqual({ success: true });
      expect(await members().count()).toBe(0);
      expect(await trail()).toEqual([
        { user_id: PARTNER, action: "household.joined" },
        { user_id: PERSON, action: "household.left" },
      ]);
    });

    it("answers with the switch or target it saved, on, off and cleared", async () => {
      await joinUp();
      for (const shares of [true, false]) {
        await expect(service.updateRetirementSharing(PERSON, shares)).resolves.toEqual({
          sharesRetirementEstimate: shares,
        });
        await expect(service.updateIncomeComparisonSharing(PERSON, shares)).resolves.toEqual({
          sharesIncomeComparison: shares,
        });
      }
      for (const yearlyGbp of [31_250.75, 0, null]) {
        await expect(service.updateRetirementTarget(PERSON, yearlyGbp)).resolves.toEqual({
          yearlyGbp,
        });
      }
    });

    it("every household write and read tells a person in none so", async () => {
      const item = randomUUID();
      for (const act of [
        () => service.updateSharedAccount(PERSON, item, true),
        () => service.updateSharedBudgetLine(PERSON, item, true),
        () => service.updateRetirementSharing(PERSON, true),
        () => service.updateRetirementTarget(PERSON, 1),
        () => service.updateIncomeComparisonSharing(PERSON, true),
        () => service.view(PERSON, NOW),
        () => service.retirement(PERSON, NOW),
        () => service.childBenefitCharge(PERSON, NOW),
        () => service.budget(PERSON, NOW),
      ]) {
        await expect(act()).rejects.toMatchObject(NOT_IN_ONE);
      }
    });

    it("lists accounts by name, then whose, then balance", async () => {
      await joinUp();
      await share(PERSON, { name: "Pot", balance: 30 });
      await share(PERSON, { name: "Pot", balance: -10 });
      await share(PARTNER, { name: "Pot", balance: 5 });
      await share(PERSON, { name: "Pot", balance: 20 });
      await share(PARTNER, { name: "apples", balance: 7 });
      await share(PERSON, { name: "Zoo", balance: 1 });
      const { accounts } = await service.view(PERSON, NOW);
      expect(accounts.map((a) => [a.name, a.addedBy, a.wholeBalance])).toEqual([
        ["apples", "other", 7],
        ["Pot", "other", 5],
        ["Pot", "you", -10],
        ["Pot", "you", 20],
        ["Pot", "you", 30],
        ["Zoo", "you", 1],
      ]);
    });

    it("gives every field of a shared account, with my share only of my own joint one", async () => {
      await joinUp();
      const mine = await share(PERSON, {
        name: "Trust fund",
        type: "Saving",
        accountSubtype: "junior_isa",
        childMoney: true,
        balance: 80,
      });
      const joint = await share(PERSON, {
        name: "Joint",
        balance: 200,
        ownership: "joint",
        sharePercent: 25,
      });
      await share(PARTNER, {
        name: "Home loan",
        type: "Mortgage",
        accountSubtype: "retired_subtype",
        repaymentType: "interest-only",
        balance: -1000,
        ownership: "joint",
        sharePercent: 60,
      });
      await expect(service.view(PERSON, NOW)).resolves.toEqual({
        accounts: [
          {
            accountId: null,
            name: "Home loan",
            type: "Mortgage",
            accountSubtype: null,
            childMoney: false,
            ownership: "joint",
            wholeBalance: -1000,
            myShare: null,
            addedBy: "other",
            history: [],
            original: null,
          },
          {
            accountId: joint,
            name: "Joint",
            type: "Current",
            accountSubtype: null,
            childMoney: false,
            ownership: "joint",
            wholeBalance: 200,
            // 25% of 200.00.
            myShare: 50,
            addedBy: "you",
            history: [],
            original: null,
          },
          {
            accountId: mine,
            name: "Trust fund",
            type: "Saving",
            accountSubtype: "junior_isa",
            childMoney: true,
            ownership: "sole",
            wholeBalance: 80,
            myShare: null,
            addedBy: "you",
            history: [],
            original: null,
          },
        ],
        // Child money is in no total. Assets 200.00 x 25% = 50.00, debt 1,000.00 x 60% = 600.00,
        // so 50.00 - 600.00 = -550.00.
        netWorth: { netWorth: -550, totalAssets: 50, totalLiabilities: 600 },
        netWorthHistory: [],
        conversion: null,
      });
    });

    it("counts an account held before it was added in earlier months, once past months are shared", async () => {
      await joinUp();
      const mine = await share(PERSON, { name: "Bills" });
      const theirs = await share(PARTNER, { name: "Saver", type: "Saving", heldBefore: true });
      await service.updateSharedAccountPast(PERSON, mine, true);
      await addMonth(mine, PERSON, 9, 1000);
      await addMonth(mine, PERSON, 12, 1100);
      await addMonth(theirs, PARTNER, 12, 500);
      const history = async () =>
        (await service.view(PERSON, NOW)).netWorthHistory.map((m) => [m.month, m.netWorth]);
      // The partner has not shared past months, so nothing says the £500 was there in September.
      expect(await history()).toEqual([
        ["2026-09", 1000],
        ["2026-12", 1600],
      ]);
      await service.updateSharedAccountPast(PARTNER, theirs, true);
      expect(await history()).toEqual([
        ["2026-09", 1500],
        ["2026-12", 1600],
      ]);
    });

    it("dates the income answer by the day asked, whether or not both share", async () => {
      await profile(PERSON, { ...PAID, annualSalary: 70_000 });
      await profile(PARTNER, { ...PAID, annualSalary: 40_000 });
      await joinUp();
      const lastYear = new Date("2026-03-10T12:00:00.000Z");
      await expect(service.childBenefitCharge(PERSON, lastYear)).resolves.toEqual({
        higherIncome: null,
        taxYear: "2025/26",
      });
      await service.updateIncomeComparisonSharing(PERSON, true);
      await service.updateIncomeComparisonSharing(PARTNER, true);
      await expect(service.childBenefitCharge(PARTNER, lastYear)).resolves.toEqual({
        higherIncome: "other",
        taxYear: "2025/26",
      });
      await expect(service.childBenefitCharge(PERSON, lastYear)).resolves.toEqual({
        higherIncome: "you",
        taxYear: "2025/26",
      });
    });
  },
);
