import { legalPageFromHistory } from "@flump/business-details";
import type { FindManyOptions, InsertResult } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { TermsAcceptance } from "../../entities/terms-acceptance.entity";
import { meets, singleWhere } from "../../testing/fake-repository";
import { AGREED_CACHE_MS, newestPair, TermsAcceptanceService } from "./terms-acceptance.service";
import type {
  TermsAcceptanceInsert,
  TermsAcceptanceManager,
  TermsAcceptanceRepo,
} from "./terms-acceptance.service";

// LEGAL_PAGES today (packages/business-details): terms 0.2 (from 2026-12-25), with 0.1 (from
// 2026-11-25) before it; privacy notice 0.7 (also from 2026-12-25, published 2026-12-11), with 0.6
// (from 2026-12-10), 0.5 (from 2026-12-02), 0.4 (from 2026-11-26) and 0.3, 0.2 and 0.1 (from
// 2026-11-25) before it. So on 2026-12-25 the pair in force is terms 0.2 with privacy 0.7, and only
// those satisfy it. Before that, terms 0.1 with privacy 0.6 is in force.
const NOW = new Date("2026-12-25T12:00:00Z");
/** The day terms 0.2 and privacy 0.7 were published, 14 days before they apply. */
const PUBLISHED = new Date("2026-12-11T12:00:00Z");

type Row = {
  userId: string;
  termsVersionAgreed: string;
  privacyNoticeVersionShown: string;
  acceptedAt: Date;
};

type Options = FindManyOptions<TermsAcceptance>;

function serviceWith(rows: Array<Row>) {
  const matches = (options: Options | undefined, row: Row) => {
    const where = singleWhere(options);
    return (
      meets(where.userId, row.userId) &&
      meets(where.termsVersionAgreed, row.termsVersionAgreed) &&
      meets(where.privacyNoticeVersionShown, row.privacyNoticeVersionShown)
    );
  };
  const count = vi.fn(
    async (options?: Options) => rows.filter((row) => matches(options, row)).length,
  );
  // Honours `where` and `order` as the database would: unsorted unless asked for newest first.
  const find = vi.fn(async (options?: Options) => {
    const found = rows.filter((row) => matches(options, row));
    return options?.order?.acceptedAt === "DESC"
      ? found.sort((a, b) => b.acceptedAt.getTime() - a.acceptedAt.getTime())
      : found;
  });
  const execute = vi.fn(async (): Promise<Pick<InsertResult, "raw">> => ({ raw: [{}] }));
  const builder = {
    into: (): TermsAcceptanceInsert => builder,
    values: vi.fn((): TermsAcceptanceInsert => builder),
    orIgnore: (): TermsAcceptanceInsert => builder,
    execute,
  };
  const manager = {
    transaction: <R>(work: (m: TermsAcceptanceManager) => Promise<R>) =>
      work({ createQueryBuilder: () => ({ insert: () => builder }) }),
  };
  // Spied in place: a vi.fn wrapper would lose the transaction's generic result type.
  vi.spyOn(manager, "transaction");
  const repository: TermsAcceptanceRepo = { count, find, manager };
  return { service: new TermsAcceptanceService(repository), repository, count, builder, manager };
}

const row = (userId: string, terms: string, privacy: string, at = "2026-11-25T10:00:00Z"): Row => ({
  userId,
  termsVersionAgreed: terms,
  privacyNoticeVersionShown: privacy,
  acceptedAt: new Date(at),
});

describe("TermsAcceptanceService.hasAgreedToTermsInForce", () => {
  it("is true for the pair in force and false with no row", async () => {
    const { service } = serviceWith([row("u1", "0.2", "0.7")]);
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(true);
    expect(await service.hasAgreedToTermsInForce("u2", NOW)).toBe(false);
  });

  it("does not count an agreement shown an older privacy notice than the one in force", async () => {
    const { service } = serviceWith([row("u1", "0.2", "0.1")]);
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(false);
  });

  it("caches a yes for 30 seconds and never caches a no", async () => {
    const rows: Array<Row> = [];
    const { service, count } = serviceWith(rows);
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(false);
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(false);
    expect(count).toHaveBeenCalledTimes(2);

    rows.push(row("u1", "0.2", "0.7"));
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(true);
    // Within the time limit: answered from the cache, even after the row is gone.
    rows.length = 0;
    const justBefore = new Date(NOW.getTime() + AGREED_CACHE_MS - 1);
    expect(await service.hasAgreedToTermsInForce("u1", justBefore)).toBe(true);
    expect(count).toHaveBeenCalledTimes(3);
    // At the limit the table is read again.
    const atLimit = new Date(NOW.getTime() + AGREED_CACHE_MS);
    expect(await service.hasAgreedToTermsInForce("u1", atLimit)).toBe(false);
    expect(count).toHaveBeenCalledTimes(4);
  });

  it("forgets the oldest cached yes once 10,000 are held", async () => {
    // Everyone has agreed: a count of 1 for any user, without scanning 10,001 rows each time.
    const count = vi.fn(async () => 1);
    const service = new TermsAcceptanceService({ ...serviceWith([]).repository, count });
    for (let i = 0; i <= 10_000; i++) {
      await service.hasAgreedToTermsInForce(`u${i}`, NOW);
    }
    expect(count).toHaveBeenCalledTimes(10_001);
    // u0 was cached first and pushed out by u10000; u1 is still cached.
    await service.hasAgreedToTermsInForce("u1", NOW);
    expect(count).toHaveBeenCalledTimes(10_001);
    await service.hasAgreedToTermsInForce("u0", NOW);
    expect(count).toHaveBeenCalledTimes(10_002);
  });

  it("propagates a failed read, so the guard can fail closed", async () => {
    const { service, count } = serviceWith([]);
    count.mockRejectedValueOnce(new Error("connection refused"));
    await expect(service.hasAgreedToTermsInForce("u1", NOW)).rejects.toThrow("connection refused");
  });
});

describe("TermsAcceptanceService.status", () => {
  it("asks a person with no agreement to agree, for the first time", async () => {
    const { service } = serviceWith([]);
    const status = await service.status("u1", NOW);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: true });
    expect(status.terms).toEqual({
      version: "0.2",
      updated: "11 December 2026",
      effectiveFrom: "2026-12-25",
      path: "/terms",
      changed: false,
    });
    expect(status.privacyNotice).toMatchObject({
      version: "0.7",
      path: "/privacy",
      changed: false,
    });
  });

  it("marks only the privacy notice changed for someone who agreed under privacy 0.1", async () => {
    const { service } = serviceWith([row("u1", "0.2", "0.1")]);
    const status = await service.status("u1", NOW);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
    expect(status.terms.changed).toBe(false);
    expect(status.privacyNotice.changed).toBe(true);
  });

  it("reads the caller's latest agreement when there are several", async () => {
    const { service } = serviceWith([
      row("u1", "0.2", "0.7", "2026-12-11T09:00:00Z"),
      row("u1", "0.2", "0.1", "2026-11-20T10:00:00Z"),
      // Another user's rows never count for u1.
      row("u2", "0.2", "0.1", "2026-12-11T11:00:00Z"),
    ]);
    const status = await service.status("u1", NOW);
    expect(status).toMatchObject({ required: false, agreed: true, firstTime: false });
    expect(status.privacyNotice.changed).toBe(false);
  });
});

describe("TermsAcceptanceService.status, agreed", () => {
  it("needs both the newest terms and the newest privacy notice", async () => {
    // Terms 0.1 is not the newest (0.2), even with the newest privacy notice.
    const { service } = serviceWith([row("u1", "0.1", "0.7")]);
    expect((await service.status("u1", NOW)).agreed).toBe(false);
  });

  it("orders by time when reading the latest agreement", async () => {
    // Stored oldest first: only an ordered read finds the 0.7 row as the latest.
    const { service } = serviceWith([
      row("u1", "0.2", "0.1", "2026-11-20T10:00:00Z"),
      row("u1", "0.2", "0.7", "2026-12-11T09:00:00Z"),
    ]);
    expect((await service.status("u1", NOW)).privacyNotice.changed).toBe(false);
  });
});

describe("TermsAcceptanceService on the day terms 0.2 and privacy 0.7 were published", () => {
  it("does not require someone who agreed to terms 0.1 under privacy 0.6, and offers the change", async () => {
    const { service } = serviceWith([row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")]);
    expect(await service.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(true);
    const status = await service.status("u1", PUBLISHED);
    // Not required and not yet agreed: the web app shows the "change coming" notice on home.
    expect(status).toMatchObject({ required: false, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({
      version: "0.2",
      effectiveFrom: "2026-12-25",
      changed: true,
    });
    expect(status.privacyNotice).toMatchObject({
      version: "0.7",
      effectiveFrom: "2026-12-25",
      changed: true,
    });
  });

  it("requires that same person to agree once both apply on 25 December", async () => {
    const { service } = serviceWith([row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")]);
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(false);
    expect((await service.status("u1", NOW)).required).toBe(true);
  });

  it("still requires someone shown only an older privacy notice than 0.6", async () => {
    // Privacy 0.6 (from 10 December) is in force on 11 December; 0.5 no longer satisfies it.
    const { service } = serviceWith([row("u1", "0.1", "0.5")]);
    expect(await service.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(false);
  });
});

describe("TermsAcceptanceService.accept", () => {
  it("inserts the pair once, in a transaction, and reports whether it wrote", async () => {
    const { service, builder, manager } = serviceWith([]);
    await expect(service.accept("u1", newestPair())).resolves.toEqual({ recorded: true });
    expect(manager.transaction).toHaveBeenCalledTimes(1);
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.7",
    });
    builder.execute.mockResolvedValueOnce({ raw: [] });
    await expect(service.accept("u1", newestPair())).resolves.toEqual({ recorded: false });
  });
});

describe("TermsAcceptanceService with a terms change coming (a test history)", () => {
  // Terms 0.2 published, applying from 9 December 2026 (UK); 0.1 in force until then.
  const pages = [
    legalPageFromHistory({
      key: "terms",
      path: "/terms",
      label: "Terms",
      title: "Terms of use",
      history: [
        { version: "0.2", updated: "25 November 2026", effectiveFrom: "2026-12-09" },
        { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
      ],
    }),
    legalPageFromHistory({
      key: "privacy",
      path: "/privacy",
      label: "Privacy",
      title: "Privacy notice",
      history: [{ version: "0.2", updated: "25 November 2026", effectiveFrom: "2026-11-25" }],
    }),
  ];
  const withPages = (rows: Array<Row>) => {
    const made = serviceWith(rows);
    made.service.pages = pages;
    return made;
  };

  it("never answers from the cache once a new version comes into force", async () => {
    const { service, count } = withPages([row("u1", "0.1", "0.2")]);
    // Agreed to 0.1, cached ten seconds before midnight (GMT, so UK midnight is UTC midnight).
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-08T23:59:50Z"))).toBe(
      true,
    );
    // Five seconds after midnight, well inside the 30-second limit: 0.2 is in force, read again.
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-09T00:00:05Z"))).toBe(
      false,
    );
    expect(count).toHaveBeenCalledTimes(2);
  });

  it("counts an early agreement to the coming version, before and after its date", async () => {
    const { service } = withPages([row("u1", "0.2", "0.2")]);
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-01T12:00:00Z"))).toBe(
      true,
    );
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-10T12:00:00Z"))).toBe(
      true,
    );
  });

  it("offers the coming version without requiring it", async () => {
    const { service } = withPages([row("u1", "0.1", "0.2")]);
    const status = await service.status("u1", new Date("2026-12-01T12:00:00Z"));
    expect(status).toMatchObject({ required: false, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({
      version: "0.2",
      effectiveFrom: "2026-12-09",
      changed: true,
    });
    expect(status.privacyNotice.changed).toBe(false);
  });

  it("records the newest pair from its own pages", () => {
    expect(newestPair(pages)).toEqual({ termsVersion: "0.2", privacyNoticeVersion: "0.2" });
  });
});
