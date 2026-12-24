import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { PlanService } from "../../billing/plan.service";
import { hashInviteToken } from "../../common/invite-token";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDeletionTombstone } from "../../entities/account-deletion-tombstone.entity";
import { EntitlementGrant } from "../../entities/entitlement-grant.entity";
import { PlusInvitation } from "../../entities/plus-invitation.entity";
import { PlusMember } from "../../entities/plus-member.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { resolveTombstoneKey, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { PlusSharingService } from "./plus-sharing.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PAYER = ["user", "plus-rules", String(Date.now())].join("_");
const MEMBER = `${PAYER}_member`;
const THIRD = `${PAYER}_third`;
const OTHER_PAYER = `${PAYER}_other`;
const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);
const JOINED = new Date("2026-12-01T09:30:00.000Z");

const refusal = (status: number, code: string, message: string) => ({
  status,
  response: { code, message },
});
const UNUSABLE = refusal(410, "invite_unusable", "This link cannot be used.");
const NOT_PAYING = refusal(409, "not_paying_for_two", "You do not pay for Flump Plus for two.");
const TAKEN = refusal(
  409,
  "second_person_already_joined",
  "Somebody already has the second place on your plan.",
);
const ALREADY = refusal(
  409,
  "already_on_plan_for_two",
  "Somebody already pays for your Flump Plus.",
);
const NOTHING = {
  paysForTwo: false,
  canMoveTo: [],
  secondPerson: null,
  invitation: null,
  paidForByOther: null,
};

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "Plus for two answers and refusals (real Postgres)",
  () => {
    let ds: DataSource;
    let service: PlusSharingService;
    let refs = 0;

    const members = () => ds.getRepository(PlusMember);
    const invitations = () => ds.getRepository(PlusInvitation);
    const grants = () => ds.getRepository(EntitlementGrant);
    const pay = (userId: string, fields: Partial<EntitlementGrant> = {}) => {
      refs += 1;
      return grants().insert({
        userId,
        source: "stripe",
        plan: "annual",
        people: 2,
        providerRef: `sub_${refs}`,
        status: "active",
        currentPeriodEnd: inDays(30),
        endedReason: null,
        ...fields,
      });
    };
    const place = (memberUserId: string, payerUserId: string, endsAt: Date | null = null) =>
      members().insert({ memberUserId, payerUserId, joinedAt: JOINED, endsAt });
    const erase = async (userId: string) => {
      const key = must(resolveTombstoneKey(process.env).key, "tombstone key");
      await ds.getRepository(AccountDeletionTombstone).insert({
        subjectHash: tombstoneSubjectHash(key, userId),
        deletedAt: JOINED,
        identityDeletedAt: null,
        expiresAt: new Date("2028-12-01T09:30:00.000Z"),
      });
    };
    const placed = async () =>
      (await members().find({ order: { memberUserId: "ASC" } })).map((m) => [
        m.memberUserId,
        m.payerUserId,
      ]);

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      service = new PlusSharingService(ds, new PlanService(ds, { isEnabled: async () => true }));
    });

    beforeEach(async () => {
      await ds.query(
        `TRUNCATE "plus_members", "plus_invitations", "entitlement_grants",
                  "account_deletion_tombstones" CASCADE`,
      );
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    it("somebody with no plan has nothing", async () => {
      await expect(service.get(PAYER)).resolves.toEqual(NOTHING);
    });

    it.each<[string, Partial<EntitlementGrant>, Array<string>]>([
      ["a year's plan moves only to the year for two", { plan: "annual" }, ["annual"]],
      ["a month's plan moves to either", { plan: "monthly" }, ["monthly", "annual"]],
      ["a plan from a store cannot move", { source: "app_store" }, []],
      ["an ended plan cannot move", { currentPeriodEnd: inDays(-1) }, []],
    ])("for one person, %s", async (_name, fields, canMoveTo) => {
      await pay(PAYER, { people: 1, ...fields });
      await expect(service.get(PAYER)).resolves.toEqual({ ...NOTHING, canMoveTo });
    });

    it("shows the payer their link, then the second place, and its end once removed", async () => {
      await pay(PAYER);
      await pay(PAYER, { people: 1 });
      const { token, expiresAt } = await service.createInvitation(PAYER);
      expect(Date.parse(expiresAt)).toBeGreaterThan(inDays(7).getTime() - 60_000);
      expect(Date.parse(expiresAt)).toBeLessThan(inDays(7).getTime() + 60_000);
      await expect(service.get(PAYER)).resolves.toEqual({
        ...NOTHING,
        paysForTwo: true,
        invitation: { expiresAt },
      });
      await expect(service.acceptInvitation(MEMBER, token)).resolves.toEqual({ status: "joined" });
      expect(await invitations().count()).toBe(0);
      await members().update({ memberUserId: MEMBER }, { joinedAt: JOINED });
      await expect(service.get(PAYER)).resolves.toEqual({
        ...NOTHING,
        paysForTwo: true,
        secondPerson: { joinedAt: JOINED.toISOString(), endsAt: null },
      });
      await expect(service.get(MEMBER)).resolves.toEqual({
        ...NOTHING,
        paidForByOther: { endsAt: null },
      });

      await expect(service.remove(PAYER)).resolves.toEqual({ success: true });
      const ends = must((await members().findOneByOrFail({ memberUserId: MEMBER })).endsAt);
      expect(ends.getTime()).toBeGreaterThan(inDays(14).getTime() - 60_000);
      expect(ends.getTime()).toBeLessThan(inDays(14).getTime() + 60_000);
      await service.remove(PAYER);
      const endsAt = ends.toISOString();
      expect((await service.get(PAYER)).secondPerson).toEqual({
        joinedAt: JOINED.toISOString(),
        endsAt,
      });
      expect((await service.get(MEMBER)).paidForByOther).toEqual({ endsAt });
    });

    it("only somebody paying for two with a free place can make a link", async () => {
      await expect(service.createInvitation(PAYER)).rejects.toMatchObject(NOT_PAYING);
      await pay(PAYER, { currentPeriodEnd: inDays(-1) });
      await expect(service.createInvitation(PAYER)).rejects.toMatchObject(NOT_PAYING);
      await pay(PAYER);
      await place(MEMBER, PAYER, inDays(1));
      await expect(service.createInvitation(PAYER)).rejects.toMatchObject(TAKEN);
      expect(await invitations().count()).toBe(0);
    });

    it("a new link replaces the last one, and cancelling twice answers the same", async () => {
      await pay(PAYER);
      const first = await service.createInvitation(PAYER);
      const second = await service.createInvitation(PAYER);
      expect((await invitations().find()).map((row) => row.tokenHash)).toEqual([
        hashInviteToken(second.token),
      ]);
      await expect(service.previewInvitation(MEMBER, first.token)).rejects.toMatchObject(UNUSABLE);
      for (const _time of [1, 2]) {
        await expect(service.cancelInvitation(PAYER)).resolves.toEqual({ success: true });
        expect(await invitations().count()).toBe(0);
      }
    });

    it("the preview says whether the caller has Plus of their own, and uses nothing up", async () => {
      await pay(PAYER);
      await pay(THIRD, { people: 1 });
      await pay(OTHER_PAYER, { currentPeriodEnd: inDays(-1) });
      const { token } = await service.createInvitation(PAYER);
      await expect(service.previewInvitation(MEMBER, token)).resolves.toEqual({
        hasOwnPlus: false,
      });
      await expect(service.previewInvitation(THIRD, token)).resolves.toEqual({ hasOwnPlus: true });
      expect(await invitations().count()).toBe(1);
      expect(await placed()).toEqual([]);
    });

    it.each<[string, () => Promise<void>]>([
      [
        "expired",
        async () => {
          await invitations().update({ payerUserId: PAYER }, { expiresAt: inDays(-0.001) });
        },
      ],
      ["whose payer was erased", () => erase(PAYER)],
      [
        "whose payer stopped paying",
        async () => {
          await grants().update({ userId: PAYER }, { status: "ended" });
        },
      ],
      [
        "whose place was taken",
        async () => {
          await place(THIRD, PAYER);
        },
      ],
    ])("a link %s cannot be previewed or used, and is kept", async (_name, spoil) => {
      await pay(PAYER);
      const { token } = await service.createInvitation(PAYER);
      await spoil();
      const before = await placed();
      await expect(service.previewInvitation(MEMBER, token)).rejects.toMatchObject(UNUSABLE);
      await expect(service.acceptInvitation(MEMBER, token)).rejects.toMatchObject(UNUSABLE);
      expect(await placed()).toEqual(before);
      expect(await invitations().count()).toBe(1);
    });

    it("the payer cannot use their own link", async () => {
      await pay(PAYER);
      const { token } = await service.createInvitation(PAYER);
      await expect(service.previewInvitation(PAYER, token)).rejects.toMatchObject(UNUSABLE);
      await expect(service.acceptInvitation(PAYER, token)).rejects.toMatchObject(UNUSABLE);
      expect(await placed()).toEqual([]);
    });

    it("somebody already on a live plan for two is told so, and the link is kept", async () => {
      await pay(PAYER);
      await pay(OTHER_PAYER);
      await place(MEMBER, OTHER_PAYER);
      const { token } = await service.createInvitation(PAYER);
      await expect(service.previewInvitation(MEMBER, token)).rejects.toMatchObject(ALREADY);
      await expect(service.acceptInvitation(MEMBER, token)).rejects.toMatchObject(ALREADY);
      expect(await placed()).toEqual([[MEMBER, OTHER_PAYER]]);
      expect(await invitations().count()).toBe(1);
    });

    it("joining clears the caller's place on an ended plan and one whose notice ran out", async () => {
      await pay(PAYER);
      await place(MEMBER, OTHER_PAYER);
      await place(THIRD, PAYER, inDays(-1));
      const { token } = await service.createInvitation(PAYER);
      await expect(service.acceptInvitation(MEMBER, token)).resolves.toEqual({ status: "joined" });
      expect(await placed()).toEqual([[MEMBER, PAYER]]);
    });

    it("leaving frees only the caller's own place", async () => {
      await place(MEMBER, PAYER);
      await place(THIRD, OTHER_PAYER);
      await expect(service.leave(MEMBER)).resolves.toEqual({ success: true });
      expect(await placed()).toEqual([[THIRD, OTHER_PAYER]]);
      await expect(service.leave(PAYER)).resolves.toEqual({ success: true });
      expect(await placed()).toEqual([[THIRD, OTHER_PAYER]]);
    });
  },
);
