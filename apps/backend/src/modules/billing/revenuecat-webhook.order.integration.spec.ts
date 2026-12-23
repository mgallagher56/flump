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
import { PlanService } from "../../billing/plan.service";
import type { RevenueCatEvent } from "../../billing/revenuecat";
import { cliDataSourceOptions } from "../../data-source.options";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { RevenueCatWebhookService } from "./revenuecat-webhook.service";

// The orders of store messages that the verify-plus-payments skill found, on real Postgres: every
// scenario is delivered in every order, and each message twice. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:56441/flump_plus_test \
//     bunx vp test run --project db src/modules/billing/revenuecat-webhook.order.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SECRET = ["Bearer", "order", "spec"].join(" ");
const PAYER = ["user", "order", "payer"].join("_");
const SECOND = ["user", "order", "second"].join("_");
const RESTORED = ["user", "order", "restored"].join("_");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type Message = Partial<RevenueCatEvent>;

function orders<T>(items: ReadonlyArray<T>): Array<Array<T>> {
  if (items.length <= 1) {
    return [[...items]];
  }
  return items.flatMap((item, i) =>
    orders([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

const purchase = (boughtAt: number, days: number, people: 1 | 2 = 1): Message => ({
  type: "RENEWAL",
  product_id: people === 2 ? "flump_plus_two_monthly" : "flump_plus_monthly",
  purchased_at_ms: boughtAt,
  expiration_at_ms: boughtAt + days * DAY,
  event_timestamp_ms: boughtAt,
});
const refund = (of: Message, at: number): Message => ({
  ...of,
  type: "CANCELLATION",
  cancel_reason: "CUSTOMER_SUPPORT",
  event_timestamp_ms: at,
});
const reversal = (of: Message, at: number): Message => ({
  ...of,
  type: "REFUND_REVERSED",
  event_timestamp_ms: at,
});
const transfer = (from: string, to: string, at: number): Message => ({
  type: "TRANSFER",
  transferred_from: [from],
  transferred_to: [to],
  event_timestamp_ms: at,
});

const kinds = (messages: ReadonlyArray<Message>) =>
  messages.map((m) => `${m.type}@${m.event_timestamp_ms}`).join(" > ");

const end = (of: Message) => must(of.expiration_at_ms ?? undefined, "expiration_at_ms");

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "store messages in any order (real Postgres)",
  () => {
    let ds: DataSource;
    let webhook: RevenueCatWebhookService;
    let plans: PlanService;
    let made = 0;
    const now = Date.now();

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: await discoverMigrations(),
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      for (const userId of [PAYER, SECOND, RESTORED]) {
        await ds.query(
          `INSERT INTO "terms_acceptances" ("user_id", "terms_version", "privacy_notice_version") VALUES ($1, '0.1', '0.1')`,
          [userId],
        );
      }
      await ds.query(
        `INSERT INTO "plus_members" ("member_user_id", "payer_user_id") VALUES ($1, $2)`,
        [SECOND, PAYER],
      );
      webhook = new RevenueCatWebhookService(ds);
      plans = new PlanService(ds, { isEnabled: async () => true });
    });

    beforeEach(() => {
      vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", SECRET);
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => {});
      vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    async function until(userId: string) {
      const { plus, until: ends } = await plans.getEntitlement(userId);
      return plus && ends ? Date.parse(ends) : null;
    }

    /** Delivers the messages in this order, each twice, and answers who has Plus and until when. */
    async function deliver(messages: ReadonlyArray<Message>) {
      await ds.query(`DELETE FROM "entitlement_grants"`);
      made += 1;
      for (const [i, message] of messages.entries()) {
        const event = {
          id: `evt-${made}-${i}`,
          app_user_id: PAYER,
          store: "APP_STORE",
          environment: "PRODUCTION",
          original_transaction_id: `otx-${made}`,
          ...message,
        };
        const body = Buffer.from(JSON.stringify({ api_version: "1.0", event }), "utf8");
        await webhook.handleWebhook(body, SECRET);
        await webhook.handleWebhook(body, SECRET);
      }
      return {
        payer: await until(PAYER),
        second: await until(SECOND),
        restored: await until(RESTORED),
      };
    }

    async function everyOrder(
      messages: ReadonlyArray<Message>,
      expected: { payer?: number; second?: number; restored?: number },
      allowed: (order: ReadonlyArray<Message>) => boolean = () => true,
    ) {
      const wrong: Array<string> = [];
      for (const order of orders(messages).filter(allowed)) {
        const got = await deliver(order);
        const want = { payer: null, second: null, restored: null, ...expected };
        if (JSON.stringify(got) !== JSON.stringify(want)) {
          wrong.push(`${kinds(order)}: ${JSON.stringify(got)}`);
        }
      }
      expect(wrong).toEqual([]);
    }

    it("S1: subscribing again soon after a refund keeps Plus, though the refund's message was made later", async () => {
      const first = purchase(now - 5 * DAY, 30);
      const again = purchase(now - 2 * HOUR, 30);
      await everyOrder([first, refund(first, now - HOUR), again], { payer: end(again) });
    });

    it("S2: a refunded renewal stays refunded, though it was charged before its period starts", async () => {
      const first = purchase(now - 29 * DAY, 30);
      const renewal = { ...purchase(now + DAY, 30), event_timestamp_ms: now - 2 * HOUR };
      await everyOrder([first, renewal, refund(renewal, now - HOUR)], {});
    });

    it("S3: a second refund counts though it arrives before the purchase it refunds", async () => {
      const first = purchase(now - 5 * DAY, 30);
      const again = purchase(now - 3 * DAY, 30, 2);
      await everyOrder([first, refund(first, now - 4 * DAY), again, refund(again, now - DAY)], {});
    });

    it("S4: a reversed refund gives Plus back, and refunding it again takes it away", async () => {
      const bought = purchase(now - 5 * DAY, 30, 2);
      const refunded = refund(bought, now - 4 * DAY);
      const reversed = reversal(bought, now - 3 * DAY);
      await everyOrder([bought, refunded, reversed], { payer: end(bought), second: end(bought) });
      await everyOrder([bought, refunded, reversed, refund(bought, now - DAY)], {});
    });

    it("S5: purchases restored in another account go with it, with every payment made since", async () => {
      const first = purchase(now - 29 * DAY, 30);
      const moved = transfer(PAYER, RESTORED, now - 3 * HOUR);
      const renewal = {
        ...purchase(now + DAY, 30),
        app_user_id: RESTORED,
        event_timestamp_ms: now - 2 * HOUR,
      };
      await everyOrder(
        [first, moved, renewal],
        { restored: end(renewal) },
        // A transfer that arrives before any purchase has nothing to move (finding K1).
        (order) => order[0] !== moved,
      );
      // RevenueCat gives up on the transfer: the next payment names the new account.
      await everyOrder([first, renewal], { restored: end(renewal) });
    });

    it("S6: a move between one and two people leaves the plan paid for last", async () => {
      const one = purchase(now - 5 * DAY, 30);
      const two = purchase(now - 4 * DAY, 20, 2);
      const late: Message = { ...one, type: "BILLING_ISSUE" };
      await everyOrder([one, two, late, refund(one, now - 3 * DAY)], {
        payer: end(two),
        second: end(two),
      });
      // Google Play cuts the first period after a move, so the plan first held can end later.
      const back = purchase(now - 3 * DAY, 10);
      await everyOrder([one, two, back], { payer: end(back) });
    });

    it("a transfer with no time still outranks an event made before it", async () => {
      const bought = purchase(now - 5 * DAY, 30);
      const got = await deliver([
        bought,
        { ...transfer(PAYER, RESTORED, 0), event_timestamp_ms: null },
        { ...bought, type: "CANCELLATION", event_timestamp_ms: now - HOUR },
      ]);
      expect(got).toEqual({ payer: null, second: null, restored: end(bought) });
    });

    it("a refund that names an account Flump does not have ends the grant, and never makes one", async () => {
      const bought = purchase(now - 5 * DAY, 30, 2);
      const gone = ["user", "order", "gone"].join("_");
      const refunded = { ...refund(bought, now - HOUR), app_user_id: gone };
      expect(await deliver([bought, refunded])).toEqual({
        payer: null,
        second: null,
        restored: null,
      });
      await deliver([refunded]);
      expect(await ds.query(`SELECT 1 FROM "entitlement_grants"`)).toEqual([]);
    });
  },
);
