import "reflect-metadata";
import { legalPage } from "@flump/business-details";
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
import { cliDataSourceOptions } from "../../data-source.options";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { DisabledMailer, InMemoryMailer, MailError } from "../../mail/mailer";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import {
  LEGAL_NOTICE_LIMITS,
  legalNoticeIdempotencyKey,
  LegalNoticesService,
  systemLegalNoticeClock,
} from "./legal-notices.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
vi.mock("@flump/business-details", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flump/business-details")>();
  return { ...actual, legalPage: vi.fn<typeof actual.legalPage>(actual.legalPage) };
});

const NOW = new Date("2026-12-20T10:00:00.000Z");
const TERMS = must(legalPage("terms").history[0], "newest terms");
const HISTORY = [
  ["9.4", "2027-02-01"],
  ["9.3", "2027-02-01"],
  ["9.2", "2027-02-01"],
  ["9.1", "2027-02-01"],
  ["9.0", "2027-01-01"],
].map(([version = "", effectiveFrom = ""]) => ({ ...TERMS, version, effectiveFrom }));
const SUMMARY = "Changes one thing.";
const [A, B, C] = ["1_person_a", "2_person_b", "3_person_c"] as const;
const addressOf = (userId: string) => `${userId}@example.invalid`;

const SEND = { document: "terms", dryRun: false };
const BASE = {
  document: "terms",
  version: TERMS.version,
  effectiveFrom: TERMS.effectiveFrom,
  summary: SUMMARY,
  mailConfigured: true,
  dryRun: false,
};
const refusal = (status: number, code: string, message: string) => ({
  status,
  response: { code, message },
});

describe("legal notices without a database", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hashes the user id into the retry key", () => {
    // SHA-256 of "abc" starts ba7816bf 8f01cfea 414140de 5dae2223 (the FIPS 180 example): 32 hex.
    const subject = ["ba7816bf", "8f01cfea", "414140de", "5dae2223"].join("");
    expect(legalNoticeIdempotencyKey("privacy", "0.3", "abc")).toBe(
      `legal-notice/privacy/0.3/${subject}`,
    );
  });

  it("reads the real time and waits as long as asked", async () => {
    vi.useFakeTimers({ now: NOW });
    expect(systemLegalNoticeClock.now()).toEqual(NOW);
    const woke = vi.fn<() => void>();
    const waiting = systemLegalNoticeClock.sleep(600).then(woke);
    await vi.advanceTimersByTimeAsync(599);
    expect(woke).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(woke).toHaveBeenCalledTimes(1);
    await waiting;
  });
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "legal notice batches and refusals (real Postgres)",
  () => {
    let ds: DataSource;
    let identity: InMemoryIdentityAdapter;
    let mailer: InMemoryMailer;
    let clock: number;
    let sleep: ReturnType<typeof vi.fn<(ms: number) => Promise<void>>>;
    let warn: ReturnType<typeof vi.fn<(message: unknown) => void>>;

    const serviceWith = (
      summaryOf: (document: string, version: string) => string | undefined = (_, version) =>
        version === TERMS.version ? SUMMARY : undefined,
    ) =>
      new LegalNoticesService(
        ds,
        identity,
        mailer,
        { now: () => new Date(clock), sleep },
        summaryOf,
      );

    const agree = async (...people: Array<string>) => {
      await ds.query(
        `INSERT INTO "terms_acceptances" ("user_id", "terms_version", "privacy_notice_version")
         SELECT unnest($1::varchar[]), '0.1', '0.1'`,
        [people],
      );
    };
    const withAddress = async (...people: Array<string>) => {
      await agree(...people);
      for (const person of people) {
        identity.emails.set(person, addressOf(person));
      }
    };
    const states = async () =>
      (
        await ds.query<Array<{ user_id: string; state: string }>>(
          `SELECT "user_id", CASE WHEN "sent_at" IS NOT NULL THEN 'sent'
             ELSE COALESCE("skipped_reason", 'open') END AS "state"
           FROM "legal_notices" ORDER BY "user_id"`,
        )
      ).map((row) => [row.user_id, row.state]);
    const sentTo = () => mailer.sent.map((message) => message.to);
    const failRecording = () => {
      const query = ds.query.bind(ds);
      vi.spyOn(ds, "query").mockImplementation(async (sql, parameters) => {
        if (String(sql).startsWith(`UPDATE "legal_notices"`)) {
          throw new Error("connection lost: secret detail");
        }
        return query(sql, parameters);
      });
    };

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
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await ds.query(
        `TRUNCATE "legal_notices", "terms_acceptances", "account_deletion_tombstones"`,
      );
      identity = new InMemoryIdentityAdapter();
      mailer = new InMemoryMailer();
      clock = NOW.getTime();
      sleep = vi.fn<(ms: number) => Promise<void>>(async (ms) => {
        clock += ms;
      });
      warn = vi.fn<(message: unknown) => void>();
      vi.spyOn(Logger.prototype, "warn").mockImplementation(warn);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    describe("refusals", () => {
      it("names each bad field of the request, under body", async () => {
        await expect(serviceWith().run({ document: "cookies", extra: 1 })).rejects.toMatchObject({
          status: 400,
          response: {
            code: "validation_failed",
            message: "Request failed validation",
            issues: [
              { path: "body.document", code: "invalid_value", message: expect.any(String) },
              { path: "body.dryRun", code: "invalid_type", message: expect.any(String) },
              { path: "body.extra", code: "unrecognized_keys", message: "Unknown field" },
            ],
          },
        });
      });

      it("says email is not set up, and claims nobody", async () => {
        await withAddress(A);
        const off = new LegalNoticesService(ds, identity, new DisabledMailer(), {
          now: () => NOW,
          sleep,
        });
        await expect(off.run(SEND)).rejects.toMatchObject(
          refusal(503, "mail_not_configured", "Email is not set up on the server."),
        );
        expect(await states()).toEqual([]);
      });

      it("says why the provider's refusal stopped the batch, then can send again", async () => {
        await withAddress(A, B);
        mailer.failWith = new MailError("rejected", 403);
        const service = serviceWith();
        await expect(service.run(SEND)).rejects.toMatchObject(
          refusal(
            502,
            "mail_rejected",
            "The email service refused to send. Check the API key and the sending domain.",
          ),
        );
        expect(await states()).toEqual([[A, "open"]]);

        mailer.failWith = null;
        expect(await service.run(SEND)).toEqual({
          ...BASE,
          pending: 2,
          sent: 2,
          skipped: 0,
          failed: 0,
          remaining: 0,
        });
      });

      it("refuses a second send while the first runs, and allows one after it", async () => {
        await withAddress(A);
        const service = serviceWith();
        const send = mailer.send.bind(mailer);
        const second = vi.fn<(error: unknown) => void>();
        vi.spyOn(mailer, "send").mockImplementation(async (message) => {
          await service.run(SEND).catch(second);
          return send(message);
        });

        expect(await service.run(SEND)).toMatchObject({ sent: 1, remaining: 0 });
        expect(second).toHaveBeenCalledTimes(1);
        expect(second.mock.calls[0]?.[0]).toMatchObject(
          refusal(409, "notice_not_ready", "A send is already running. Try again when it ends."),
        );
        expect(await service.run(SEND)).toMatchObject({ pending: 0, sent: 0 });
      });
    });

    describe("the change summary", () => {
      beforeEach(() => {
        vi.mocked(legalPage).mockReturnValue({ ...legalPage("terms"), history: HISTORY });
      });

      afterEach(() => {
        vi.mocked(legalPage).mockReset();
      });

      it("reads oldest first and leaves out a version that has none", async () => {
        const lines = new Map([
          ["9.4", "Newest."],
          ["9.3", "Second."],
          ["9.1", "Fourth."],
        ]);
        expect(
          await serviceWith((_, version) => lines.get(version)).run({
            document: "terms",
            dryRun: true,
          }),
        ).toMatchObject({ summary: "Fourth. Second. Newest." });
      });

      it("leaves out a version that applies on another day", async () => {
        const asked = vi.fn<(document: string, version: string) => string>((_, v) => `v${v}`);
        const { summary } = await serviceWith(asked).run({ document: "terms", dryRun: true });
        expect(summary).toBe("v9.1 v9.2 v9.3 v9.4");
      });
    });

    describe("who is reached in one call", () => {
      it("reads past a first page of exactly 100 people with no address", async () => {
        await ds.query(
          `INSERT INTO "terms_acceptances" ("user_id", "terms_version", "privacy_notice_version")
           SELECT 'person_' || lpad(n::text, 3, '0'), '0.1', '0.1' FROM generate_series(1, 101) n`,
        );
        identity.emails.set("person_101", addressOf("person_101"));

        expect(LEGAL_NOTICE_LIMITS.pageSize).toBe(100);
        expect(await serviceWith().run(SEND)).toEqual({
          ...BASE,
          pending: 101,
          sent: 1,
          skipped: 100,
          failed: 0,
          remaining: 0,
        });
        expect(sentTo()).toEqual([addressOf("person_101")]);
        expect(sleep).not.toHaveBeenCalled();
      });

      it("sends in user id order, waiting only between sends", async () => {
        await agree(B);
        await withAddress(C, A);
        await serviceWith().run(SEND);
        expect(sentTo()).toEqual([addressOf(A), addressOf(C)]);
        expect(await states()).toEqual([
          [A, "sent"],
          [B, "no_address"],
          [C, "sent"],
        ]);
        expect(sleep.mock.calls).toEqual([[600], [600]]);
      });

      it.each([
        ["just under", 14_999, 2],
        ["exactly", 15_000, 1],
        ["just over", 15_001, 1],
      ])("stops once the time used is %s 15 seconds: %d ms", async (_, used, sent) => {
        await withAddress(A, B);
        sleep.mockImplementation(async () => {
          clock += used;
        });
        expect(await serviceWith().run(SEND)).toMatchObject({ sent, remaining: 2 - sent });
      });
    });

    describe("when one step fails", () => {
      it("counts a failed address lookup, claims nothing for them and carries on", async () => {
        await withAddress(A, B);
        vi.spyOn(identity, "getUserContact").mockRejectedValueOnce(new Error("down: secret"));
        expect(await serviceWith().run(SEND)).toEqual({
          ...BASE,
          pending: 2,
          sent: 1,
          skipped: 0,
          failed: 1,
          remaining: 1,
        });
        expect(await states()).toEqual([[B, "sent"]]);
        expect(warn.mock.calls).toEqual([["Legal notice: address lookup failed: Error (down)"]]);
      });

      it("counts a failed claim, sends that person nothing and carries on", async () => {
        await withAddress(A, B);
        vi.spyOn(ds, "transaction").mockRejectedValueOnce(new Error("lost: secret"));
        expect(await serviceWith().run(SEND)).toMatchObject({ sent: 1, failed: 1, remaining: 1 });
        expect(sentTo()).toEqual([addressOf(B)]);
        expect(warn.mock.calls).toEqual([["Legal notice: claim failed: Error (lost)"]]);
      });

      it("counts an unavailable provider as failed and tries the next person", async () => {
        await withAddress(A, B);
        const send = mailer.send.bind(mailer);
        vi.spyOn(mailer, "send")
          .mockRejectedValueOnce(new MailError("unavailable", 500))
          .mockImplementation(send);
        expect(await serviceWith().run(SEND)).toMatchObject({ sent: 1, failed: 1, remaining: 1 });
        expect(await states()).toEqual([
          [A, "open"],
          [B, "sent"],
        ]);
        expect(warn.mock.calls).toEqual([
          ["Legal notice: send failed: MailError (Mail not sent) status=500"],
        ]);
      });

      it("counts an email that went as sent even when that could not be recorded", async () => {
        await withAddress(A);
        failRecording();
        expect(await serviceWith().run(SEND)).toMatchObject({ sent: 1, failed: 0, remaining: 1 });
        expect(await states()).toEqual([[A, "open"]]);
        expect(warn.mock.calls).toEqual([
          ["Legal notice: mark sent failed: Error (connection lost)"],
        ]);
      });

      it("counts a refused address as failed even when that could not be recorded", async () => {
        await withAddress(A);
        mailer.failWith = new MailError("recipient_rejected", 422);
        failRecording();
        expect(await serviceWith().run(SEND)).toMatchObject({ sent: 0, failed: 1, remaining: 1 });
        expect(await states()).toEqual([[A, "open"]]);
        expect(warn.mock.calls).toEqual([["Legal notice: record failed: Error (connection lost)"]]);
      });

      it("sends nothing to someone another server emailed after the list was read", async () => {
        await withAddress(A);
        vi.spyOn(identity, "getUserContact").mockImplementationOnce(async () => {
          await ds.query(
            `INSERT INTO "legal_notices" ("user_id", "document", "version", "sent_at")
             VALUES ($1, 'terms', $2, now())`,
            [A, TERMS.version],
          );
          return { email: addressOf(A), name: null };
        });
        expect(await serviceWith().run(SEND)).toMatchObject({ sent: 0, skipped: 1, remaining: 0 });
        expect(mailer.sent).toEqual([]);
      });
    });
  },
);
