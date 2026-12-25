import { randomUUID } from "node:crypto";
import "reflect-metadata";
import {
  BUSINESS_PEOPLE_MAX,
  isPageEnabled,
  isSetUpDue,
  RECEIPT_ALLOWANCE_BYTES,
} from "@flump/api-contract";
import type { BusinessPersonRole, SaveBusinessPaymentRequest } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { hashInviteToken } from "../../common/invite-token";
import { cliDataSourceOptions } from "../../data-source.options";
import { BusinessMember } from "../../entities/business-member.entity";
import { BusinessPayment } from "../../entities/business-payment.entity";
import { Business } from "../../entities/business.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  AddBusinessPeople1799100000000,
  BUSINESS_PEOPLE_DOWN_REFUSAL,
} from "../../migrations/AddBusinessPeople1799100000000";
import { SettingsAreas } from "../../product/joined-areas.module";
import { InMemoryReceiptObjectStore, newReceiptKey } from "../../receipts/receipt-object-store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { CountingReceiptCleanup, receiptStoreDeps } from "../../testing/receiptStoreDeps";
import { BusinessMoneyService } from "./business-money.service";
import { BusinessPeopleService } from "./business-people.service";
import { BusinessService } from "./business.service";
import { YearPackService } from "./year-pack.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = `sam_${randomUUID()}`;
const PRIYA = `priya_${randomUUID()}`;
const KIT = `kit_${randomUUID()}`;
const NOBODY = randomUUID();

const payment = (over: Partial<SaveBusinessPaymentRequest> = {}): SaveBusinessPaymentRequest => ({
  costId: null,
  name: "Hosting",
  paidTo: "Railway",
  amount: 4.6,
  original: null,
  paidOn: "2026-12-03",
  paidBy: "owner",
  sharePercent: null,
  repaidOn: null,
  notes: null,
  ...over,
});

const refused = (status: number, code?: string) =>
  code === undefined ? { status } : { status, response: { code } };

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "people in a business (real Postgres)",
  () => {
    let ds: DataSource;
    let business: BusinessService;
    let money: BusinessMoneyService;
    let people: BusinessPeopleService;
    let cleanup: CountingReceiptCleanup;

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
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "businesses"`);
      await ds.query(`DELETE FROM "user_profiles"`);
      await ds.query(`DELETE FROM "receipt_object_deletions"`);
      cleanup = new CountingReceiptCleanup();
      const deps = receiptStoreDeps(
        new InMemoryReceiptObjectStore(),
        cleanup,
        allowAllPlanService(),
      );
      business = new BusinessService(ds, ...deps);
      money = new BusinessMoneyService(ds);
      people = new BusinessPeopleService(ds, cleanup, new SettingsAreas());
      await business.save(SAM, { name: "Acme Ltd", ownerName: "Sam" }, undefined);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const add = async (name = "Priya", role: BusinessPersonRole = "director") =>
      (await people.add(SAM, { name, role })).person;
    const join = async (userId = PRIYA, name = "Priya", role: BusinessPersonRole = "director") => {
      const { id } = await add(name, role);
      const { token } = await people.createInvitation(SAM, id);
      await people.acceptInvitation(userId, token);
      return id;
    };
    const pay = async (userId: string, over: Partial<SaveBusinessPaymentRequest> = {}) =>
      (await business.addPayment(userId, payment(over))).payment;
    const memberRow = (id: string) => ds.getRepository(BusinessMember).findOneBy({ id });
    const expire = (id: string) =>
      ds.query(
        `UPDATE "business_members" SET "invite_expires_at" = now() - interval '1 second' WHERE "id" = $1`,
        [id],
      );

    describe("the owner's list", () => {
      it("holds people by name and role, and changes once for each version", async () => {
        const person = await add();
        expect(person).toMatchObject({ name: "Priya", role: "director", joinedAt: null });
        expect(person.invitedUntil).toBeNull();
        const version = new Date(person.updatedAt);
        const next = { name: "Priya S", role: "bookkeeper" } as const;
        const { person: changed } = await people.update(SAM, person.id, next, version);
        expect(changed).toMatchObject({ ...next, id: person.id });
        await expect(people.update(SAM, person.id, next, version)).rejects.toMatchObject(
          refused(412),
        );
        expect((await business.get(SAM)).people).toEqual([changed]);
      });

      it("is one business's only", async () => {
        const { id } = await add();
        await business.save(KIT, { name: "Kit Ltd" }, undefined);
        const body = { name: "X", role: "director" } as const;
        const tries = [
          () => people.update(KIT, id, body, undefined),
          () => people.remove(KIT, id),
          () => people.createInvitation(KIT, id),
          () => people.cancelInvitation(KIT, id),
          () => people.handOver(KIT, id),
        ];
        for (const attempt of tries) {
          await expect(attempt()).rejects.toMatchObject(refused(404));
        }
        expect((await business.get(KIT)).people).toEqual([]);
        expect(await memberRow(id)).toMatchObject({ name: "Priya", inviteTokenHash: null });
      });

      it("stops at the ceiling, even for two at once", async () => {
        for (let i = 1; i < BUSINESS_PEOPLE_MAX; i += 1) {
          await add(`Person ${i}`);
        }
        const results = await Promise.allSettled([add("One"), add("Two")]);
        expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
      });

      it("never keeps the link's token itself", async () => {
        const { id } = await add();
        const { token } = await people.createInvitation(SAM, id);
        const [row] = await ds.query<Array<{ invite_token_hash: string }>>(
          `SELECT * FROM "business_members" WHERE "id" = $1`,
          [id],
        );
        expect(JSON.stringify(row)).not.toContain(token);
        expect(row).toMatchObject({ invite_token_hash: hashInviteToken(token) });
      });
    });

    describe("an invitation", () => {
      it("shows what it is for, works once, and gives the person their place", async () => {
        const { id } = await add();
        const { token, expiresAt } = await people.createInvitation(SAM, id);
        expect((await business.get(SAM)).people[0]).toMatchObject({ invitedUntil: expiresAt });
        expect(await people.previewInvitation(PRIYA, token)).toEqual({
          business: "Acme Ltd",
          ownerName: "Sam",
          name: "Priya",
          role: "director",
        });
        await people.acceptInvitation(PRIYA, token);
        const theirs = await business.get(PRIYA);
        expect(theirs.business?.name).toBe("Acme Ltd");
        expect(theirs.access).toEqual({ role: "director", memberId: id });
        expect(theirs.people[0]).toMatchObject({ id, invitedUntil: null });
        expect(theirs.people[0]?.joinedAt).not.toBeNull();
        await expect(people.acceptInvitation(KIT, token)).rejects.toMatchObject(
          refused(410, "invite_unusable"),
        );
      });

      it("shows them the business, and never makes them set up their own money first", async () => {
        const profileOf = (userId: string) =>
          ds.getRepository(UserProfile).findOneByOrFail({ userId });
        await ds.getRepository(UserProfile).save({
          userId: KIT,
          enabledPages: ["budget"],
          onboardingCompleted: true,
          introsSeen: ["tour"],
        });
        await join();
        await join(KIT, "Kit");
        const [fresh, settled] = [await profileOf(PRIYA), await profileOf(KIT)];
        expect(isPageEnabled(fresh.enabledPages, "business")).toBe(true);
        expect([isSetUpDue(fresh), fresh.onboardingCompleted]).toEqual([false, false]);
        expect(settled.enabledPages).toEqual(expect.arrayContaining(["budget", "business"]));
        expect(settled.introsSeen).toEqual(["tour"]);
      });

      it("answers the same for one that is old, replaced, cancelled, expired or made up", async () => {
        const { id } = await add();
        const { token: replaced } = await people.createInvitation(SAM, id);
        const { token: cancelled } = await people.createInvitation(SAM, id);
        await people.cancelInvitation(SAM, id);
        const other = await add("Lee");
        const { token: expired } = await people.createInvitation(SAM, other.id);
        await expire(other.id);
        for (const token of [replaced, cancelled, expired, `${expired}x`, "", undefined, 7]) {
          for (const use of ["previewInvitation", "acceptInvitation"] as const) {
            await expect(people[use](KIT, token)).rejects.toMatchObject(
              refused(410, "invite_unusable"),
            );
          }
        }
        expect((await business.get(KIT)).business).toBeNull();
        expect((await business.get(SAM)).people.map((p) => p.invitedUntil)).toEqual([null, null]);
      });

      it("is used by one of two people who open it at once", async () => {
        const { id } = await add();
        const { token } = await people.createInvitation(SAM, id);
        const results = await Promise.allSettled([
          people.acceptInvitation(PRIYA, token),
          people.acceptInvitation(KIT, token),
        ]);
        expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(results.find((r) => r.status === "rejected")).toMatchObject({
          reason: refused(410, "invite_unusable"),
        });
      });

      it("is refused to somebody who has a business or is in one, the owner too", async () => {
        await business.save(KIT, { name: "Kit Ltd" }, undefined);
        await join();
        const { id } = await add("Lee");
        const { token } = await people.createInvitation(SAM, id);
        for (const userId of [SAM, KIT, PRIYA]) {
          await expect(people.previewInvitation(userId, token)).rejects.toMatchObject(
            refused(409, "already_in_business"),
          );
          await expect(people.acceptInvitation(userId, token)).rejects.toMatchObject(
            refused(409, "already_in_business"),
          );
        }
        await people.acceptInvitation(NOBODY, token);
      });

      it("never leaves a person with a business and a place in another", async () => {
        const { id } = await add();
        const { token } = await people.createInvitation(SAM, id);
        await Promise.allSettled([
          people.acceptInvitation(PRIYA, token),
          business.save(PRIYA, { name: "Priya Ltd" }, undefined),
        ]);
        const own = await ds.getRepository(Business).countBy({ userId: PRIYA });
        const places = await ds.getRepository(BusinessMember).countBy({ memberUserId: PRIYA });
        expect(own + places).toBe(1);
      });

      it("cannot be made for somebody who has joined", async () => {
        const id = await join();
        await expect(people.createInvitation(SAM, id)).rejects.toMatchObject(refused(409));
      });
    });

    describe("a role", () => {
      it("lets everybody keep the records, and both see the same ones", async () => {
        await join();
        await join(KIT, "Kit", "bookkeeper");
        for (const userId of [PRIYA, KIT]) {
          await pay(userId, { paidBy: "business" });
          await money.addDate(userId, {
            name: "Accounts",
            dueOn: "2027-09-22",
            repeats: "yearly",
            doneOn: null,
            notes: null,
          });
        }
        const [owner, director, bookkeeper] = await Promise.all(
          [SAM, PRIYA, KIT].map((userId) => business.get(userId)),
        );
        expect(must(owner).payments).toHaveLength(2);
        expect(must(owner).dates).toHaveLength(2);
        for (const seen of [director, bookkeeper]) {
          expect(must(seen).payments).toEqual(must(owner).payments);
          expect(must(seen).dates).toEqual(must(owner).dates);
        }
        expect(must(bookkeeper).access?.role).toBe("bookkeeper");
      });

      it("does not take a new business's name for a rename by somebody who joined", async () => {
        await join();
        await expect(business.save(PRIYA, { name: "Priya Ltd" }, undefined)).rejects.toMatchObject(
          refused(412),
        );
        expect((await business.get(SAM)).business?.name).toBe("Acme Ltd");
      });

      it("lets a director rename the business, and only the owner change their own name", async () => {
        await join();
        await join(KIT, "Kit", "bookkeeper");
        await expect(business.save(KIT, { name: "New Ltd" }, undefined)).rejects.toMatchObject(
          refused(403),
        );
        const seen = must((await business.get(PRIYA)).business, "the business").updatedAt;
        const renamed = await business.save(PRIYA, { name: "New Ltd" }, new Date(seen));
        expect(renamed.business).toMatchObject({ name: "New Ltd", ownerName: "Sam" });
        await expect(
          business.save(PRIYA, { name: "New Ltd", ownerName: "Not Sam" }, undefined),
        ).rejects.toMatchObject(refused(403));
      });

      it("leaves the people and what becomes of the business to the owner", async () => {
        const id = await join();
        const lee = await add("Lee");
        const body = { name: "X", role: "director" } as const;
        const tries = [
          () => people.add(PRIYA, body),
          () => people.update(PRIYA, lee.id, body, undefined),
          () => people.remove(PRIYA, lee.id),
          () => people.createInvitation(PRIYA, lee.id),
          () => people.cancelInvitation(PRIYA, lee.id),
          () => people.handOver(PRIYA, id),
          () => people.close(PRIYA, "Acme Ltd"),
        ];
        for (const attempt of tries) {
          await expect(attempt()).rejects.toMatchObject(refused(403));
        }
      });

      it("never tells the others about an open link", async () => {
        await join();
        const lee = await add("Lee");
        await people.createInvitation(SAM, lee.id);
        const seen = (await business.get(PRIYA)).people.find((p) => p.id === lee.id);
        expect(seen?.invitedUntil).toBeNull();
      });
    });

    describe("who paid", () => {
      it("is the person adding it unless they say, and null for the owner", async () => {
        const id = await join();
        expect((await pay(SAM)).paidByMemberId).toBeNull();
        expect((await pay(PRIYA)).paidByMemberId).toBe(id);
        expect((await pay(PRIYA, { paidByMemberId: null })).paidByMemberId).toBeNull();
        expect((await pay(SAM, { paidByMemberId: id })).paidByMemberId).toBe(id);
        expect((await pay(PRIYA, { paidBy: "business" })).paidByMemberId).toBeNull();
      });

      it("stays as it was when a change does not say", async () => {
        const id = await join();
        const first = await pay(PRIYA);
        const { payment: second } = await business.updatePayment(
          SAM,
          first.id,
          payment({ amount: 5 }),
          undefined,
        );
        expect(second).toMatchObject({ amount: 5, paidByMemberId: id });
      });

      it("is the person who says it was their own money after all", async () => {
        const id = await join();
        const companys = await pay(SAM, { paidBy: "business" });
        const { payment: now } = await business.updatePayment(
          PRIYA,
          companys.id,
          payment(),
          undefined,
        );
        expect(now.paidByMemberId).toBe(id);
      });

      it("is in the owner's currency, whatever each of them uses", async () => {
        await join();
        const profiles = ds.getRepository(UserProfile);
        await profiles.save(profiles.create({ userId: SAM, currency: "EUR" }));
        const inEuros = { original: { amount: 4.6, currency: "EUR", rate: 1 } };
        const cost = {
          name: "Hosting",
          paidTo: null,
          amount: 4.6,
          frequency: "monthly" as const,
          status: "active" as const,
          dueDate: null,
          sharePercent: null,
          notes: null,
          ...inEuros,
        };
        await expect(pay(PRIYA, inEuros)).rejects.toMatchObject(refused(400));
        await expect(business.addCost(PRIYA, cost)).rejects.toMatchObject(refused(400));
        expect((await business.get(PRIYA)).currency).toBe("EUR");
        const pack = await new YearPackService(ds, new InMemoryReceiptObjectStore()).read(PRIYA, {
          from: "2026-01-01",
          to: "2026-12-31",
        });
        expect(pack.currency).toBe("EUR");
      });

      it("counts receipts towards the owner's plan, whoever adds them", async () => {
        await join();
        const theirs = await pay(PRIYA);
        const asked: Array<string> = [];
        const plan = allowAllPlanService();
        vi.spyOn(plan, "assertWithinLimit").mockImplementation(async (userId) => {
          asked.push(userId);
        });
        const service = new BusinessService(
          ds,
          ...receiptStoreDeps(new InMemoryReceiptObjectStore(), cleanup, plan),
        );
        await service.uploadReceipt(PRIYA, theirs.id, {
          body: Buffer.from("%PDF-1.7\nreceipt body"),
          contentType: "application/pdf",
          filenameHeader: "r.pdf",
          expected: undefined,
        });
        expect(new Set(asked)).toEqual(new Set([SAM]));
      });

      it("is only ever somebody in this business", async () => {
        await business.save(KIT, { name: "Kit Ltd" }, undefined);
        const { id } = await add();
        for (const paidByMemberId of [id, NOBODY]) {
          await expect(pay(KIT, { paidByMemberId })).rejects.toMatchObject(refused(404));
        }
      });

      it("counts receipts against the owner's allowance, whoever adds them", async () => {
        await join();
        const theirs = await pay(PRIYA);
        const full = await pay(SAM);
        await ds.query(
          `UPDATE "business_payments" SET "receipt_key" = $2, "receipt_size" = $3,
             "receipt_filename" = 'f.pdf', "receipt_mime_type" = 'application/pdf',
             "receipt_attached_at" = now() WHERE "id" = $1`,
          [full.id, newReceiptKey(), RECEIPT_ALLOWANCE_BYTES],
        );
        await expect(
          business.uploadReceipt(PRIYA, theirs.id, {
            body: Buffer.from("%PDF-1.7\nreceipt body"),
            contentType: "application/pdf",
            filenameHeader: "r.pdf",
            expected: undefined,
          }),
        ).rejects.toMatchObject({ response: { code: "receipt_allowance_full" } });
      });
    });

    describe("leaving", () => {
      it("keeps the name of somebody the business has paid or owes, with no account", async () => {
        const id = await join();
        const paid = await pay(PRIYA);
        expect(await people.remove(SAM, id)).toEqual({ id, kept: true });
        expect((await business.get(PRIYA)).business).toBeNull();
        expect((await business.get(SAM)).people).toMatchObject([
          { id, name: "Priya", joinedAt: null, left: true },
        ]);
        expect((await business.get(SAM)).payments).toMatchObject([
          { id: paid.id, paidByMemberId: id },
        ]);
      });

      it("removes the name of anybody else", async () => {
        const id = await join();
        expect(await people.remove(SAM, id)).toEqual({ id, kept: false });
        expect((await business.get(SAM)).people).toEqual([]);
      });

      it("is the person's own choice too, but not the owner's or a stranger's", async () => {
        const id = await join();
        await pay(PRIYA);
        await people.leave(PRIYA);
        expect(await memberRow(id)).toMatchObject({ memberUserId: null, name: "Priya" });
        await expect(people.leave(PRIYA)).rejects.toMatchObject(refused(404));
        await expect(people.leave(SAM)).rejects.toMatchObject(refused(409));
        const { token } = await people.createInvitation(SAM, id);
        await people.acceptInvitation(PRIYA, token);
        expect((await business.get(PRIYA)).access?.memberId).toBe(id);
        expect((await business.get(SAM)).people).toMatchObject([{ id, left: false }]);
      });

      it("keeps the name only as long as a payment does", async () => {
        const id = await join();
        const lee = await add("Lee");
        const first = await pay(PRIYA);
        const second = await pay(PRIYA);
        const lees = await pay(SAM, { paidByMemberId: lee.id });
        await people.leave(PRIYA);
        await business.deletePayment(SAM, first.id);
        expect(await memberRow(id)).not.toBeNull();
        await business.updatePayment(SAM, second.id, payment({ paidByMemberId: null }), undefined);
        expect(await memberRow(id)).toBeNull();
        await business.deletePayment(SAM, lees.id);
        expect(await memberRow(lee.id)).not.toBeNull();
      });

      it("keeps a name whose link is open, and forgets it once that is cancelled", async () => {
        const id = await join();
        const { id: paid } = await pay(PRIYA);
        await people.leave(PRIYA);
        await people.createInvitation(SAM, id);
        await business.deletePayment(SAM, paid);
        expect(await memberRow(id)).not.toBeNull();
        await people.cancelInvitation(SAM, id);
        expect(await memberRow(id)).toBeNull();
      });

      it("stops a change that was already on its way", async () => {
        const id = await join();
        const { id: paid } = await pay(PRIYA);
        const date = {
          name: "VAT",
          dueOn: "2027-01-07",
          repeats: "never",
          doneOn: null,
          notes: null,
        } as const;
        const { date: saved } = await money.addDate(SAM, date);
        const late: Array<Promise<unknown>> = [];
        await ds.transaction(async (em) => {
          await em.query(`SELECT 1 FROM "businesses" FOR UPDATE`);
          late.push(
            business.deletePayment(PRIYA, paid),
            business.updatePayment(PRIYA, paid, payment({ amount: 9 }), undefined),
            money.updateDate(PRIYA, saved.id, { ...date, name: "Changed" }, undefined),
            money.deleteDate(PRIYA, saved.id),
          );
          for (const each of late) {
            each.catch(() => undefined);
          }
          await vi.waitFor(async () => {
            const [row] = await ds.query(
              `SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
            );
            expect(row).toEqual({ n: 4 });
          });
          await em.query(
            `UPDATE "business_members" SET "member_user_id" = NULL, "joined_at" = NULL WHERE "id" = $1`,
            [id],
          );
        });
        for (const each of late) {
          await expect(each).rejects.toMatchObject(refused(404));
        }
        expect(await business.get(SAM)).toMatchObject({
          payments: [{ amount: 4.6 }],
          dates: [{ name: "VAT" }],
        });
      });
    });

    describe("handing over", () => {
      it("makes the director the owner, and what each is owed goes with them", async () => {
        const id = await join();
        const lee = await add("Lee", "bookkeeper");
        const sams = await pay(SAM, { amount: 7 });
        const priyas = await pay(PRIYA, { amount: 20 });
        const lees = await pay(SAM, { paidByMemberId: lee.id });
        const companys = await pay(SAM, { paidBy: "business" });
        await people.handOver(SAM, id);

        const owner = await business.get(PRIYA);
        const former = await business.get(SAM);
        expect(owner.access).toEqual({ role: "owner", memberId: null });
        expect(owner.business?.ownerName).toBe("Priya");
        expect(former.access?.role).toBe("director");
        const samsRow = former.access?.memberId;
        expect(owner.people.find((p) => p.id === samsRow)?.name).toBe("Sam");
        expect(await memberRow(id)).toBeNull();
        const after = new Map(owner.payments.map((p) => [p.id, p]));
        expect(after.get(sams.id)?.paidByMemberId).toBe(samsRow);
        expect(after.get(priyas.id)?.paidByMemberId).toBeNull();
        for (const { id: changed, updatedAt } of [sams, priyas]) {
          await expect(
            business.updatePayment(PRIYA, changed, payment(), new Date(updatedAt)),
          ).rejects.toMatchObject(refused(412));
        }
        expect(after.get(lees.id)).toEqual(lees);
        expect(after.get(companys.id)).toEqual(companys);
      });

      it("happens once when asked for five times at once, and none of them deadlocks", async () => {
        const id = await join();
        const asked = await Promise.allSettled(
          Array.from({ length: 5 }, () => people.handOver(SAM, id)),
        );
        expect(asked.map((each) => each.status).sort()).toEqual([
          "fulfilled",
          ...Array.from({ length: 4 }, () => "rejected"),
        ]);
        for (const each of asked) {
          if (each.status === "rejected") {
            expect(each.reason).toMatchObject(refused(403));
          }
        }
      });

      it("stops every open link, as the old owner has seen them", async () => {
        const id = await join();
        const lee = await add("Lee");
        const { token } = await people.createInvitation(SAM, lee.id);
        await people.handOver(SAM, id);
        const former = must((await business.get(SAM)).access?.memberId, "the former owner's row");
        await people.remove(PRIYA, former);
        await expect(people.acceptInvitation(SAM, token)).rejects.toMatchObject(refused(410));
        expect((await business.get(SAM)).business).toBeNull();
      });

      it("keeps the day each of them joined", async () => {
        const id = await join();
        const joinedAt = must((await memberRow(id))?.joinedAt, "joined");
        const { createdAt } = await ds.getRepository(Business).findOneByOrFail({ userId: SAM });
        await people.handOver(SAM, id);
        const sams = must((await business.get(SAM)).access?.memberId, "the former owner's row");
        expect((await memberRow(sams))?.joinedAt).toEqual(createdAt);
        await people.handOver(PRIYA, sams);
        const priyas = must((await business.get(PRIYA)).access?.memberId, "Priya's row");
        expect((await memberRow(priyas))?.joinedAt).toEqual(joinedAt);
      });

      it("is only to a director who has joined, by an owner who gave a name", async () => {
        const waiting = await add("Lee");
        const bookkeeper = await join(KIT, "Kit", "bookkeeper");
        for (const id of [waiting.id, bookkeeper]) {
          await expect(people.handOver(SAM, id)).rejects.toMatchObject(refused(409));
        }
        const id = await join();
        await ds.getRepository(Business).update({ userId: SAM }, { ownerName: null });
        await expect(people.handOver(SAM, id)).rejects.toMatchObject(refused(409));
        expect((await business.get(SAM)).access?.role).toBe("owner");
      });

      it("is refused when the two use different currencies, as the figures carry none", async () => {
        const id = await join();
        await ds.getRepository(UserProfile).update({ userId: PRIYA }, { currency: "EUR" });
        await expect(people.handOver(SAM, id)).rejects.toMatchObject(refused(409));
        expect((await business.get(PRIYA)).currency).toBe("GBP");
      });

      it("and the director leaving at once end in one of the two", async () => {
        const id = await join();
        await Promise.allSettled([people.handOver(SAM, id), people.leave(PRIYA)]);
        const owners = await ds.getRepository(Business).find();
        expect(owners).toHaveLength(1);
        const [{ userId } = { userId: "" }] = owners;
        const places = await ds.getRepository(BusinessMember).find();
        expect(places.map((p) => p.memberUserId)).toEqual(userId === PRIYA ? [SAM] : []);
      });
    });

    describe("closing", () => {
      it("deletes it for everybody, and queues its receipts", async () => {
        const id = await join();
        const paid = await pay(PRIYA);
        const key = newReceiptKey();
        await ds.query(
          `UPDATE "business_payments" SET "receipt_key" = $2, "receipt_size" = 3,
             "receipt_filename" = 'f.pdf', "receipt_mime_type" = 'application/pdf',
             "receipt_attached_at" = now() WHERE "id" = $1`,
          [paid.id, key],
        );
        await expect(people.close(SAM, "Acme")).rejects.toMatchObject(refused(409));
        await people.close(SAM, "Acme Ltd");
        for (const userId of [SAM, PRIYA]) {
          expect((await business.get(userId)).business).toBeNull();
        }
        expect(await memberRow(id)).toBeNull();
        expect(await ds.getRepository(BusinessPayment).count()).toBe(0);
        expect(await ds.query(`SELECT "object_key" FROM "receipt_object_deletions"`)).toEqual([
          { object_key: key },
        ]);
      });
    });

    describe("the table", () => {
      it("goes back only while nobody is in it", async () => {
        const migrate = (step: "up" | "down") =>
          ds.transaction((em) =>
            new AddBusinessPeople1799100000000()[step](must(em.queryRunner, "query runner")),
          );
        await add();
        await expect(migrate("down")).rejects.toThrow(BUSINESS_PEOPLE_DOWN_REFUSAL);
        await ds.query(`DELETE FROM "businesses"`);
        await ds.transaction(async (em) => {
          await em.query("SELECT set_config('flump.audit_delete', 'erasure', true)");
          await em.query(`DELETE FROM "audit_events" WHERE "action" LIKE 'business.%'`);
        });
        await migrate("down");
        await migrate("up");
        await business.save(SAM, { name: "Acme Ltd" }, undefined);
        expect((await add()).name).toBe("Priya");
      });
    });
  },
);
