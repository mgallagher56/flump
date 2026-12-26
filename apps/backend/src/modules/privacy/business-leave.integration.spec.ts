import { AccountExportDocument } from "@flump/api-contract";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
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
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { SettingsAreas } from "../../product/joined-areas.module";
import { InMemoryReceiptObjectStore } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import {
  allowAllPlanService,
  countingRevenueCatCleanup,
  countingStripeCleanup,
} from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { emptyEntityTables } from "../../testing/emptyTables";
import { must } from "../../testing/must";
import { CountingReceiptCleanup, receiptStoreDeps } from "../../testing/receiptStoreDeps";
import { BusinessPeopleService } from "../business/business-people.service";
import { BusinessService } from "../business/business.service";
import { UserProfileService } from "../profile/user-profile.service";
import { AccountDeletionService } from "./account-deletion.service";
import { AccountExportService } from "./account-export.service";

const OWNER = "user_business_owner";
const DIRECTOR = "user_business_director";
const OTHER_PEOPLE = {
  status: 409,
  response: {
    code: "business_has_people",
    message:
      "Other people use your business. Hand it over, remove them or close the business first.",
  },
};

const payment = (amount: number) => ({
  costId: null,
  name: "Hosting",
  paidTo: null,
  amount,
  original: null,
  paidOn: "2026-12-03",
  paidBy: "owner" as const,
  sharePercent: null,
  repaidOn: null,
  notes: "Private note",
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "a business and its people's own data (real Postgres)",
  () => {
    let ds: DataSource;
    let identity: InMemoryIdentityAdapter;
    let deletion: AccountDeletionService;
    let profiles: UserProfileService;
    let exporter: AccountExportService;
    let business: BusinessService;
    let people: BusinessPeopleService;
    let directorsRow: string;
    const revokeAll = vi.fn(async () => undefined);

    beforeAll(async () => {
      const url = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
      assertSafeTestDatabase(url, process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: url }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await emptyEntityTables(ds);
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      revokeAll.mockClear();
      identity = new InMemoryIdentityAdapter();
      const store = new InMemoryReceiptObjectStore();
      const cleanup = new CountingReceiptCleanup();
      deletion = new AccountDeletionService(
        ds,
        identity,
        { run: revokeAll },
        cleanup,
        countingStripeCleanup(),
        countingRevenueCatCleanup(),
        FLUMP_USER_DATA,
      );
      profiles = new UserProfileService(
        ds.getRepository(UserProfile),
        ds.getRepository(Account),
        ds.getRepository(AccountDetail),
        ds.getRepository(BankConnection),
        identity,
        ds,
        { revokeAll },
        deletion,
        { requirePlus: async () => undefined },
        FLUMP_USER_DATA,
      );
      exporter = new AccountExportService(ds, store, FLUMP_USER_DATA);
      business = new BusinessService(
        ds,
        ...receiptStoreDeps(store, cleanup, allowAllPlanService()),
      );
      people = new BusinessPeopleService(ds, cleanup, new SettingsAreas());

      await business.save(OWNER, { name: "Acme Ltd", ownerName: "Sam" }, undefined);
      const { person } = await people.add(OWNER, { name: "Priya", role: "director" });
      directorsRow = person.id;
      const { token } = await people.createInvitation(OWNER, person.id);
      await people.acceptInvitation(DIRECTOR, token);
      await ds.getRepository(UserProfile).save({ userId: OWNER });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const exported = async (userId: string) => {
      const chunks: Array<string> = [];
      await exporter.writeExport(userId, async (chunk) => {
        chunks.push(chunk);
      });
      return AccountExportDocument.parse(JSON.parse(chunks.join("")));
    };
    const counts = async () => ({
      businesses: await ds.getRepository(Business).count(),
      payments: await ds.getRepository(BusinessPayment).count(),
      people: await ds.getRepository(BusinessMember).count(),
    });

    describe("its owner deleting their account", () => {
      it("is refused before anything is done while somebody else uses it", async () => {
        await business.addPayment(OWNER, payment(5));
        const before = await counts();
        await expect(deletion.deleteAccount(OWNER)).rejects.toMatchObject(OTHER_PEOPLE);
        expect(await counts()).toEqual(before);
        expect(revokeAll).not.toHaveBeenCalled();
        expect(identity.deletedUsers).toEqual([]);
        await expect(deletion.isErased(OWNER)).resolves.toBe(false);
      });

      it("is refused, with nothing deleted, when somebody joins after the first check", async () => {
        await people.remove(OWNER, directorsRow);
        const { person } = await people.add(OWNER, { name: "Priya", role: "director" });
        const { token } = await people.createInvitation(OWNER, person.id);
        revokeAll.mockImplementationOnce(async () => {
          await people.acceptInvitation(DIRECTOR, token);
        });
        await expect(deletion.deleteAccount(OWNER)).rejects.toMatchObject(OTHER_PEOPLE);
        expect(await counts()).toEqual({ businesses: 1, payments: 0, people: 1 });
        expect(await ds.getRepository(UserProfile).countBy({ userId: OWNER })).toBe(1);
      });

      it.each([
        ["closing it", () => people.close(OWNER, "Acme Ltd"), { businesses: 0, people: 0 }],
        [
          "handing it over",
          () => people.handOver(OWNER, directorsRow),
          { businesses: 1, people: 0 },
        ],
        ["removing them", () => people.remove(OWNER, directorsRow), { businesses: 0, people: 0 }],
      ])("goes ahead after %s", async (_how, first, left) => {
        await first();
        await expect(deletion.deleteAccount(OWNER)).resolves.toEqual({ status: "deleted" });
        expect(await counts()).toEqual({ ...left, payments: 0 });
      });

      it("waits for a change somebody else in it is saving, then is refused with that change kept", async () => {
        const { payment: paid } = await business.addPayment(DIRECTOR, payment(20));
        const saving = ds.createQueryRunner();
        await saving.startTransaction();
        await saving.query(`SELECT "id" FROM "businesses" FOR SHARE`);
        const refused = expect(deletion.deleteAccount(OWNER)).rejects.toMatchObject(OTHER_PEOPLE);
        await vi.waitFor(async () => {
          const waiting = await ds.query(
            `SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
          );
          expect(waiting).toHaveLength(1);
        });
        await saving.query(`UPDATE "business_payments" SET "amount" = 21 WHERE "id" = $1`, [
          paid.id,
        ]);
        await saving.commitTransaction();
        await saving.release();
        await refused;
        expect(await counts()).toEqual({ businesses: 1, payments: 1, people: 1 });
      });

      it("goes ahead with people who are only names, and an open link stops working", async () => {
        await people.remove(OWNER, directorsRow);
        const { person } = await people.add(OWNER, { name: "Lee", role: "bookkeeper" });
        const { token } = await people.createInvitation(OWNER, person.id);
        await expect(deletion.deleteAccount(OWNER)).resolves.toEqual({ status: "deleted" });
        expect(await counts()).toEqual({ businesses: 0, payments: 0, people: 0 });
        await expect(people.acceptInvitation(DIRECTOR, token)).rejects.toMatchObject({
          status: 410,
        });
      });
    });

    describe("its owner clearing their figures", () => {
      it("is refused before anything is done while somebody else uses it", async () => {
        const before = await counts();
        await expect(profiles.resetFinancialData(OWNER)).rejects.toMatchObject(OTHER_PEOPLE);
        expect(await counts()).toEqual(before);
        expect(revokeAll).not.toHaveBeenCalled();
      });

      it("is refused, with nothing cleared, when somebody joins after the first check", async () => {
        await people.remove(OWNER, directorsRow);
        const { person } = await people.add(OWNER, { name: "Priya", role: "director" });
        const { token } = await people.createInvitation(OWNER, person.id);
        await ds.getRepository(UserProfile).update({ userId: OWNER }, { annualSalary: 40_000 });
        revokeAll.mockImplementationOnce(async () => {
          await people.acceptInvitation(DIRECTOR, token);
        });
        await expect(profiles.resetFinancialData(OWNER)).rejects.toMatchObject(OTHER_PEOPLE);
        const kept = await ds.getRepository(UserProfile).findOneByOrFail({ userId: OWNER });
        expect(kept.annualSalary).toBe(40_000);
        expect(await counts()).toMatchObject({ businesses: 1, people: 1 });
      });

      it("deletes the business once it is theirs alone", async () => {
        await people.remove(OWNER, directorsRow);
        await profiles.resetFinancialData(OWNER);
        expect((await counts()).businesses).toBe(0);
      });
    });

    describe("somebody else in it", () => {
      it("deleting their account leaves its records, and their name where it owes them", async () => {
        await business.addPayment(DIRECTOR, payment(20));
        await expect(deletion.deleteAccount(DIRECTOR)).resolves.toEqual({ status: "deleted" });
        const seen = await business.get(OWNER);
        expect(seen.payments).toMatchObject([{ amount: 20, paidByMemberId: directorsRow }]);
        expect(seen.people).toMatchObject([{ id: directorsRow, name: "Priya", joinedAt: null }]);
        expect(
          await ds.getRepository(BusinessMember).findOneBy({ id: directorsRow }),
        ).toMatchObject({
          memberUserId: null,
        });
      });

      it("deleting their account takes their name with it where no payment needs it", async () => {
        await expect(deletion.deleteAccount(DIRECTOR)).resolves.toEqual({ status: "deleted" });
        expect(await counts()).toEqual({ businesses: 1, payments: 0, people: 0 });
      });

      it("clearing their own figures changes nothing in it, and they stay", async () => {
        await business.addPayment(DIRECTOR, payment(20));
        const before = await business.get(OWNER);
        await profiles.resetFinancialData(DIRECTOR);
        expect(await business.get(OWNER)).toEqual(before);
        expect((await business.get(DIRECTOR)).access?.role).toBe("director");
      });
    });

    describe("an export", () => {
      it("gives its owner the records, and the names they refer to", async () => {
        await business.addPayment(DIRECTOR, payment(20));
        const doc = await exported(OWNER);
        expect(doc.businesses).toMatchObject([{ name: "Acme Ltd", ownerName: "Sam" }]);
        expect(doc.businessPayments).toMatchObject([{ paidByMemberId: directorsRow }]);
        expect(JSON.stringify(doc.notes)).toContain("Priya");
        expect(JSON.stringify(doc)).not.toContain(DIRECTOR);
      });

      it("gives somebody else in it their own place and payments, and nothing of the others", async () => {
        await people.add(OWNER, { name: "Lee", role: "bookkeeper" });
        await business.addPayment(DIRECTOR, payment(20));
        await business.addPayment(OWNER, payment(7));
        const doc = await exported(DIRECTOR);
        expect(doc.businesses).toEqual([]);
        expect(doc.businessPayments).toEqual([]);
        const notes = JSON.stringify(doc.notes);
        expect(notes).toContain("Priya");
        expect(notes).toContain("20.00 GBP");
        for (const theirs of ["Sam", "Lee", "7.00", "Private note", OWNER]) {
          expect(notes).not.toContain(theirs);
        }
        await expect(exporter.hasExportableData(DIRECTOR)).resolves.toBe(true);
      });
    });
  },
);
