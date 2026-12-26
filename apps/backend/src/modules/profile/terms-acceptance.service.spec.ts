import { LEGAL_PAGES, legalPageFromHistory } from "@flump/business-details/legal-pages";
import type { FindManyOptions, InsertResult } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import type { TermsAcceptance } from "../../entities/terms-acceptance.entity";
import { meets, singleWhere } from "../../testing/fake-repository";
import {
  AGREED_CACHE_MS,
  inForcePair,
  newestPair,
  TermsAcceptanceService,
  TermsVersionMismatchError,
} from "./terms-acceptance.service";
import type {
  TermsAcceptanceInsert,
  TermsAcceptanceManager,
  TermsAcceptanceRepo,
} from "./terms-acceptance.service";

// LEGAL_PAGES as it stood before terms 0.3 and privacy 0.9 (PAGES_BEFORE_PLUS, the pages most
// tests here use, so their dated cases stay true as new versions are added): terms 0.2 (from 2026-12-25, published 2026-12-11
// with 14 days' notice), with 0.1 (from 2026-11-25) before it; privacy notice 0.8 (from 2026-12-11,
// the day it was published, "Send feedback" notes), with 0.7 (also from 2026-12-11, so it no
// longer applies on any day), 0.6 (from 2026-12-10), 0.5 (from 2026-12-02), 0.4 (from
// 2026-11-26) and 0.3, 0.2 and 0.1 (from 2026-11-25) before it. So from 2026-12-11 the pair in
// force is terms 0.1 with privacy 0.8 (terms 0.2 or 0.1 and privacy 0.8 satisfy it), and from
// 2026-12-25 it is terms 0.2 with privacy 0.8 (only that pair satisfies it).
const NOW = new Date("2026-12-25T12:00:00Z");
/** The day terms 0.2 and privacy 0.7 and 0.8 were published; privacy 0.8 applies from that day. */
const PUBLISHED = new Date("2026-12-11T12:00:00Z");

/** Versions added with AI answers on 21 December 2026: terms 0.4 and privacy notice 0.10. */
const AI_ANSWERS_VERSIONS = new Map([
  ["terms", "0.4"],
  ["privacy", "0.10"],
]);

/** Added on 21 December 2026 with counting visits, applying with AI answers: privacy notice 0.11. */
const COUNTING_VISITS_VERSIONS = new Map([["privacy", "0.11"]]);

/** Added on 22 December 2026 with "See plans", applying with AI answers: privacy notice 0.12. */
const SEE_PLANS_VERSIONS = new Map([["privacy", "0.12"]]);

/** Added on 22 December 2026 for the number of children, applying with those: privacy notice 0.13. */
const NUMBER_OF_CHILDREN_VERSIONS = new Map([["privacy", "0.13"]]);

/** Added on 22 December 2026 without the lifetime option: terms 0.5. */
const NO_LIFETIME_VERSIONS = new Map([["terms", "0.5"]]);

/** Added on 23 December 2026 with Group expenses: terms 0.6 and privacy notice 0.14. */
const GROUP_EXPENSES_VERSIONS = new Map([
  ["terms", "0.6"],
  ["privacy", "0.14"],
]);

/** Added on 23 December 2026 with Flump Plus for two: terms 0.7 and privacy notice 0.15. */
const PLUS_FOR_TWO_VERSIONS = new Map([
  ["terms", "0.7"],
  ["privacy", "0.15"],
]);

/** Added on 23 December 2026 with changing the sign-in email: privacy notice 0.16. */
const CHANGE_EMAIL_VERSIONS = new Map([["privacy", "0.16"]]);

/** Added on 24 December 2026 with past pay: privacy notice 0.19. */
const PAST_PAY_VERSIONS = new Map([["privacy", "0.19"]]);

/** Added on 24 December 2026 with sharing a household: terms 0.11 and privacy notice 0.20. */
const HOUSEHOLD_VERSIONS = new Map([
  ["terms", "0.11"],
  ["privacy", "0.20"],
]);

const AI_SET_UP_VERSIONS = new Map([["privacy", "0.21"]]);

/** Added on 25 December 2026 with view-only access: terms 0.12 and privacy notice 0.22. */
const VIEW_ONLY_ACCESS_VERSIONS = new Map([
  ["terms", "0.12"],
  ["privacy", "0.22"],
]);

/** Added on 26 December 2026, when both stopped saying "test phase": terms 0.13 and notice 0.23. */
const NO_TEST_PHASE_VERSIONS = new Map([
  ["terms", "0.13"],
  ["privacy", "0.23"],
]);

/** Added on 26 December 2026 with the advert that brought you: privacy notice 0.24. */
const ADVERT_VERSIONS = new Map([["privacy", "0.24"]]);

const PLUS_EMAILS_VERSIONS = new Map([
  ["terms", "0.14"],
  ["privacy", "0.25"],
]);

const AI_READS_MORE_VERSIONS = new Map([["privacy", "0.26"]]);

/** Added on 23 December 2026 when invites ended: terms 0.8. */
const NO_INVITES_VERSIONS = new Map([["terms", "0.8"]]);

/** Added on 24 December 2026 when AI answers were taken out: terms 0.9 and privacy notice 0.17. */
const NO_AI_ANSWERS_VERSIONS = new Map([
  ["terms", "0.9"],
  ["privacy", "0.17"],
]);

/** Added on 24 December 2026 with one approval for reading and proposing: terms 0.10, privacy 0.18. */
const APPROVED_APPS_PROPOSE_VERSIONS = new Map([
  ["terms", "0.10"],
  ["privacy", "0.18"],
]);

/** Versions added with Flump Plus on 20 December 2026: terms 0.3 and privacy notice 0.9. */
const PLUS_VERSIONS = new Map([
  ["terms", "0.3"],
  ["privacy", "0.9"],
]);

/** LEGAL_PAGES without the versions in these maps: the pages as they stood before them. */
const pagesWithout = (...left: Array<Map<string, string>>) =>
  LEGAL_PAGES.map((page) =>
    legalPageFromHistory({
      ...page,
      history: page.history.filter((entry) =>
        left.every((versions) => entry.version !== versions.get(page.key)),
      ),
    }),
  );

/** LEGAL_PAGES before the lifetime removal, Group expenses and Plus for two: newest terms 0.4 and privacy notice 0.13. */
const PAGES_WITH_AI_ANSWERS = pagesWithout(
  APPROVED_APPS_PROPOSE_VERSIONS,
  NO_AI_ANSWERS_VERSIONS,
  NO_INVITES_VERSIONS,
  PLUS_FOR_TWO_VERSIONS,
  CHANGE_EMAIL_VERSIONS,
  PAST_PAY_VERSIONS,
  HOUSEHOLD_VERSIONS,
  AI_SET_UP_VERSIONS,
  VIEW_ONLY_ACCESS_VERSIONS,
  NO_TEST_PHASE_VERSIONS,
  ADVERT_VERSIONS,
  PLUS_EMAILS_VERSIONS,
  AI_READS_MORE_VERSIONS,
  GROUP_EXPENSES_VERSIONS,
  NO_LIFETIME_VERSIONS,
);

/** LEGAL_PAGES as they stood on 20 December 2026: newest terms 0.3 and privacy notice 0.9. */
const PAGES_BEFORE_AI_ANSWERS = pagesWithout(
  APPROVED_APPS_PROPOSE_VERSIONS,
  NO_AI_ANSWERS_VERSIONS,
  NO_INVITES_VERSIONS,
  PLUS_FOR_TWO_VERSIONS,
  CHANGE_EMAIL_VERSIONS,
  PAST_PAY_VERSIONS,
  HOUSEHOLD_VERSIONS,
  AI_SET_UP_VERSIONS,
  VIEW_ONLY_ACCESS_VERSIONS,
  NO_TEST_PHASE_VERSIONS,
  ADVERT_VERSIONS,
  PLUS_EMAILS_VERSIONS,
  AI_READS_MORE_VERSIONS,
  GROUP_EXPENSES_VERSIONS,
  NUMBER_OF_CHILDREN_VERSIONS,
  SEE_PLANS_VERSIONS,
  NO_LIFETIME_VERSIONS,
  COUNTING_VISITS_VERSIONS,
  AI_ANSWERS_VERSIONS,
);

/** LEGAL_PAGES without the Flump Plus or later versions: the pages as on 11 December 2026. */
const PAGES_BEFORE_PLUS = pagesWithout(
  APPROVED_APPS_PROPOSE_VERSIONS,
  NO_AI_ANSWERS_VERSIONS,
  NO_INVITES_VERSIONS,
  PLUS_FOR_TWO_VERSIONS,
  CHANGE_EMAIL_VERSIONS,
  PAST_PAY_VERSIONS,
  HOUSEHOLD_VERSIONS,
  AI_SET_UP_VERSIONS,
  VIEW_ONLY_ACCESS_VERSIONS,
  NO_TEST_PHASE_VERSIONS,
  ADVERT_VERSIONS,
  PLUS_EMAILS_VERSIONS,
  AI_READS_MORE_VERSIONS,
  GROUP_EXPENSES_VERSIONS,
  NUMBER_OF_CHILDREN_VERSIONS,
  SEE_PLANS_VERSIONS,
  NO_LIFETIME_VERSIONS,
  COUNTING_VISITS_VERSIONS,
  AI_ANSWERS_VERSIONS,
  PLUS_VERSIONS,
);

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
  const service = new TermsAcceptanceService(repository);
  service.pages = PAGES_BEFORE_PLUS;
  return { service, repository, count, builder, manager };
}

const row = (userId: string, terms: string, privacy: string, at = "2026-11-25T10:00:00Z"): Row => ({
  userId,
  termsVersionAgreed: terms,
  privacyNoticeVersionShown: privacy,
  acceptedAt: new Date(at),
});

describe("TermsAcceptanceService.hasAgreedToTermsInForce", () => {
  it("is true for the pair in force and false with no row", async () => {
    const { service } = serviceWith([row("u1", "0.2", "0.8")]);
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

    rows.push(row("u1", "0.2", "0.8"));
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

  it("termsLookup gives the satisfying versions until rememberAgreed, then a cached yes for that pair only", () => {
    const { service, count } = serviceWith([]);
    // On 25 December only terms 0.2 with privacy 0.8 satisfy the pair in force (see the top).
    expect(service.termsLookup("u1", NOW)).toEqual({
      termsVersions: ["0.2"],
      privacyNoticeVersions: ["0.8"],
    });
    // On 11 December terms 0.1 is in force and 0.2 (agreed early) satisfies it too.
    expect(service.termsLookup("u1", PUBLISHED)).toEqual({
      termsVersions: ["0.2", "0.1"],
      privacyNoticeVersions: ["0.8"],
    });
    service.rememberAgreed("u1", PUBLISHED);
    expect(service.termsLookup("u1", PUBLISHED)).toEqual({ agreed: true });
    // A new pair in force is never answered from the cache, nor another user.
    expect(service.termsLookup("u1", NOW)).not.toEqual({ agreed: true });
    expect(service.termsLookup("u2", PUBLISHED)).not.toEqual({ agreed: true });
    expect(count).not.toHaveBeenCalled();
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
      version: "0.8",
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
      row("u1", "0.2", "0.8", "2026-12-11T09:00:00Z"),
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
    const { service } = serviceWith([row("u1", "0.1", "0.8")]);
    expect((await service.status("u1", NOW)).agreed).toBe(false);
  });

  it("orders by time when reading the latest agreement", async () => {
    // Stored oldest first: only an ordered read finds the 0.8 row as the latest.
    const { service } = serviceWith([
      row("u1", "0.2", "0.1", "2026-11-20T10:00:00Z"),
      row("u1", "0.2", "0.8", "2026-12-11T09:00:00Z"),
    ]);
    expect((await service.status("u1", NOW)).privacyNotice.changed).toBe(false);
  });
});

const pairOf = (termsVersion: string, privacyNoticeVersion: string) => ({
  termsVersion,
  privacyNoticeVersion,
});

describe("TermsAcceptanceService on 11 December 2026: privacy 0.8 in force, terms 0.2 coming", () => {
  it("requires someone who agreed to terms 0.1 under privacy 0.6, for the privacy notice only", async () => {
    const { service } = serviceWith([row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")]);
    expect(await service.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(false);
    const status = await service.status("u1", PUBLISHED);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
    // The terms in force, unchanged for them: the screen asks only to read the privacy notice.
    expect(status.terms).toEqual({
      version: "0.1",
      updated: "25 November 2026",
      effectiveFrom: "2026-11-25",
      path: "/terms",
      changed: false,
    });
    expect(status.privacyNotice).toEqual({
      version: "0.8",
      updated: "11 December 2026",
      effectiveFrom: "2026-12-11",
      path: "/privacy",
      changed: true,
    });
  });

  it("records terms 0.1 with privacy 0.8, then offers terms 0.2 without requiring it", async () => {
    const rows = [row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")];
    const { service, builder } = serviceWith(rows);
    await expect(service.accept("u1", pairOf("0.1", "0.8"), PUBLISHED)).resolves.toEqual({
      ...pairOf("0.1", "0.8"),
      recorded: true,
    });
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.1",
      privacyNoticeVersionShown: "0.8",
    });
    rows.push(row("u1", "0.1", "0.8", "2026-12-11T12:00:00Z"));
    expect(await service.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(true);
    const status = await service.status("u1", PUBLISHED);
    // Not required and not agreed: the web app shows the "terms change" notice until 25 December.
    expect(status).toMatchObject({ required: false, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({
      version: "0.2",
      effectiveFrom: "2026-12-25",
      changed: true,
    });
    expect(status.privacyNotice).toMatchObject({ version: "0.8", changed: false });
    // On 24 December they are still not required.
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-24T23:59:59Z"))).toBe(
      true,
    );
  });

  it("refuses terms 0.2 from someone required to agree, who was shown terms 0.1", async () => {
    const { service, manager } = serviceWith([row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")]);
    await expect(service.accept("u1", pairOf("0.2", "0.8"), PUBLISHED)).rejects.toBeInstanceOf(
      TermsVersionMismatchError,
    );
    expect(manager.transaction).not.toHaveBeenCalled();
  });

  it("asks a first-time person to agree to the newest pages, terms 0.2 and privacy 0.8", async () => {
    // The /terms page carries only the terms 0.2 text, so terms 0.1 is not shown or recorded.
    const rows: Array<Row> = [];
    const { service, builder, manager } = serviceWith(rows);
    const status = await service.status("u1", PUBLISHED);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: true });
    expect(status.terms).toEqual({
      version: "0.2",
      updated: "11 December 2026",
      effectiveFrom: "2026-12-25",
      path: "/terms",
      changed: false,
    });
    expect(status.privacyNotice).toMatchObject({ version: "0.8", changed: false });
    await expect(service.accept("u1", pairOf("0.1", "0.8"), PUBLISHED)).rejects.toBeInstanceOf(
      TermsVersionMismatchError,
    );
    expect(manager.transaction).not.toHaveBeenCalled();
    await expect(service.accept("u1", pairOf("0.2", "0.8"), PUBLISHED)).resolves.toEqual({
      ...pairOf("0.2", "0.8"),
      recorded: true,
    });
    expect(builder.values).toHaveBeenCalledTimes(1);
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.8",
    });
    // Agreed early: that satisfies the pair in force now and from 25 December, so not asked again.
    rows.push(row("u1", "0.2", "0.8", "2026-12-11T12:00:00Z"));
    expect(await service.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(true);
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-24T23:59:59Z"))).toBe(
      true,
    );
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(true);
    expect(await service.status("u1", PUBLISHED)).toMatchObject({ required: false, agreed: true });
  });

  it("records what an older client sends: the versions the status lists", async () => {
    // An older web app posts status.terms.version and status.privacyNotice.version unchanged.
    const { service, builder } = serviceWith([row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")]);
    const status = await service.status("u1", PUBLISHED);
    await service.accept(
      "u1",
      pairOf(status.terms.version, status.privacyNotice.version),
      PUBLISHED,
    );
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.1",
      privacyNoticeVersionShown: "0.8",
    });
  });

  it("lets someone who agreed to the pair in force agree to terms 0.2 early, and not again", async () => {
    const rows = [row("u1", "0.1", "0.8", "2026-12-11T09:00:00Z")];
    const { service, builder } = serviceWith(rows);
    await expect(service.accept("u1", pairOf("0.2", "0.8"), PUBLISHED)).resolves.toEqual({
      ...pairOf("0.2", "0.8"),
      recorded: true,
    });
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.8",
    });
    rows.push(row("u1", "0.2", "0.8", "2026-12-11T12:00:00Z"));
    expect(await service.status("u1", PUBLISHED)).toMatchObject({ required: false, agreed: true });
    // On 25 December, terms 0.2 is in force: the early agreement covers it.
    expect(await service.hasAgreedToTermsInForce("u1", NOW)).toBe(true);
    expect(await service.status("u1", NOW)).toMatchObject({ required: false, agreed: true });
  });

  it.each([
    ["the privacy notice no longer in force", pairOf("0.1", "0.6")],
    ["coming terms with an old privacy notice", pairOf("0.2", "0.6")],
    ["a terms version that does not exist", pairOf("0.3", "0.8")],
    ["a privacy notice that does not exist", pairOf("0.1", "0.9")],
    ["a much older pair", pairOf("0.1", "0.1")],
    ["the pair in force, once the screen shows the newer pair", pairOf("0.1", "0.8")],
  ])("refuses %s, writing nothing", async (_label, sent) => {
    // Agreed to the pair in force, so the screen shows only the newer pair (0.2, 0.8): none of these.
    const { service, manager } = serviceWith([row("u1", "0.1", "0.8", "2026-12-11T09:00:00Z")]);
    await expect(service.accept("u1", sent, PUBLISHED)).rejects.toBeInstanceOf(
      TermsVersionMismatchError,
    );
    expect(manager.transaction).not.toHaveBeenCalled();
  });

  it("still requires someone shown only an older privacy notice than 0.8", async () => {
    // Privacy 0.8 is in force on 11 December; 0.7, 0.6 and 0.5 no longer satisfy it.
    const { service } = serviceWith([row("u1", "0.1", "0.5")]);
    expect(await service.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(false);
    // Agreed earlier the same day under privacy 0.7: asked again to read 0.8.
    const { service: under07 } = serviceWith([row("u1", "0.1", "0.7", "2026-12-11T09:00:00Z")]);
    expect(await under07.hasAgreedToTermsInForce("u1", PUBLISHED)).toBe(false);
    // 23:30 GMT on 10 December is still 10 December in London, when privacy 0.6 applied.
    const { service: before } = serviceWith([row("u1", "0.1", "0.6")]);
    expect(await before.hasAgreedToTermsInForce("u1", new Date("2026-12-10T23:30:00Z"))).toBe(true);
  });
});

describe("TermsAcceptanceService on 25 December 2026: terms 0.2 in force", () => {
  it("requires someone who agreed to terms 0.1 under privacy 0.8 to agree to terms 0.2", async () => {
    const { service } = serviceWith([row("u1", "0.1", "0.8", "2026-12-11T12:00:00Z")]);
    // UK midnight (GMT, so UTC midnight) is when it changes.
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-24T23:59:59Z"))).toBe(
      true,
    );
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2026-12-25T00:00:01Z"))).toBe(
      false,
    );
    const status = await service.status("u1", NOW);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({
      version: "0.2",
      effectiveFrom: "2026-12-25",
      changed: true,
    });
    expect(status.privacyNotice).toMatchObject({ version: "0.8", changed: false });
  });

  it("then refuses terms 0.1 and records terms 0.2", async () => {
    const { service, builder, manager } = serviceWith([
      row("u1", "0.1", "0.8", "2026-12-11T12:00:00Z"),
    ]);
    await expect(service.accept("u1", pairOf("0.1", "0.8"), NOW)).rejects.toBeInstanceOf(
      TermsVersionMismatchError,
    );
    expect(manager.transaction).not.toHaveBeenCalled();
    await service.accept("u1", pairOf("0.2", "0.8"), NOW);
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.8",
    });
  });
});

describe("TermsAcceptanceService across UK midnight into 25 December 2026", () => {
  // GMT in December, so UK midnight is UTC midnight: 23:59Z is 24 December, 00:00:01Z is 25th.
  const before = new Date("2026-12-24T23:59:00Z");
  const after = new Date("2026-12-25T00:00:01Z");

  it("records terms 0.2 for someone who agreed to the pair in force and was shown 0.2", async () => {
    const { service, builder } = serviceWith([row("u1", "0.1", "0.8", "2026-12-11T12:00:00Z")]);
    const status = await service.status("u1", before);
    expect(status).toMatchObject({ required: false, agreed: false });
    const shown = pairOf(status.terms.version, status.privacyNotice.version);
    expect(shown).toEqual(pairOf("0.2", "0.8"));
    // After midnight 0.2 is in force and is what the screen shows them: the same pair.
    await expect(service.accept("u1", shown, after)).resolves.toEqual({
      ...pairOf("0.2", "0.8"),
      recorded: true,
    });
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.8",
    });
  });

  it("refuses terms 0.1 from someone who had to agree and was shown 0.1 before midnight", async () => {
    const { service, manager } = serviceWith([row("u1", "0.1", "0.6", "2026-12-10T10:00:00Z")]);
    const status = await service.status("u1", before);
    expect(status).toMatchObject({ required: true, agreed: false });
    const shown = pairOf(status.terms.version, status.privacyNotice.version);
    expect(shown).toEqual(pairOf("0.1", "0.8"));
    // After midnight terms 0.1 no longer satisfies the pair in force: the screen shows 0.2 now.
    await expect(service.accept("u1", shown, after)).rejects.toBeInstanceOf(
      TermsVersionMismatchError,
    );
    expect(manager.transaction).not.toHaveBeenCalled();
    expect((await service.status("u1", after)).terms.version).toBe("0.2");
  });
});

describe("TermsAcceptanceService.accept", () => {
  it("inserts the pair once, in a transaction, and reports whether it wrote", async () => {
    const { service, builder, manager } = serviceWith([]);
    await expect(service.accept("u1", newestPair(PAGES_BEFORE_PLUS), NOW)).resolves.toEqual({
      ...newestPair(PAGES_BEFORE_PLUS),
      recorded: true,
    });
    expect(manager.transaction).toHaveBeenCalledTimes(1);
    expect(builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.8",
    });
    builder.execute.mockResolvedValueOnce({ raw: [] });
    await expect(service.accept("u1", newestPair(PAGES_BEFORE_PLUS), NOW)).resolves.toEqual({
      ...newestPair(PAGES_BEFORE_PLUS),
      recorded: false,
    });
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
    expect(inForcePair(new Date("2026-12-01T12:00:00Z"), pages)).toEqual({
      termsVersion: "0.1",
      privacyNoticeVersion: "0.2",
    });
  });
});

describe("TermsAcceptanceService with a privacy notice in force after an early terms agreement", () => {
  // Terms 0.2 applies from 20 December 2026. Someone agreed to it early under privacy 0.2; then
  // privacy 0.3 is published, applying at once on 10 December.
  const pages = [
    legalPageFromHistory({
      key: "terms",
      path: "/terms",
      label: "Terms",
      title: "Terms of use",
      history: [
        { version: "0.2", updated: "1 December 2026", effectiveFrom: "2026-12-20" },
        { version: "0.1", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
      ],
    }),
    legalPageFromHistory({
      key: "privacy",
      path: "/privacy",
      label: "Privacy",
      title: "Privacy notice",
      history: [
        { version: "0.3", updated: "10 December 2026", effectiveFrom: "2026-12-10" },
        { version: "0.2", updated: "25 November 2026", effectiveFrom: "2026-11-25" },
      ],
    }),
  ];
  const on10 = new Date("2026-12-10T12:00:00Z");

  it("keeps the terms they agreed early, asking only to read the new privacy notice", async () => {
    const made = serviceWith([row("u1", "0.2", "0.2", "2026-12-02T10:00:00Z")]);
    made.service.pages = pages;
    const status = await made.service.status("u1", on10);
    expect(status).toMatchObject({ required: true, firstTime: false });
    // Terms 0.2 (agreed early) rather than 0.1 (in force): not asked again on 20 December.
    expect(status.terms).toMatchObject({ version: "0.2", changed: false });
    expect(status.privacyNotice).toMatchObject({ version: "0.3", changed: true });
    await made.service.accept("u1", pairOf("0.2", "0.3"), on10);
    expect(made.builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.2",
      privacyNoticeVersionShown: "0.3",
    });
  });
});

/** A service on LEGAL_PAGES as they stood on 20 December 2026, newest terms 0.3 and privacy 0.9. */
function onPlusPages(rows: Array<Row>) {
  const made = serviceWith(rows);
  made.service.pages = PAGES_BEFORE_AI_ANSWERS;
  return made;
}

describe("TermsAcceptanceService with Flump Plus terms 0.3 and privacy 0.9 newest", () => {
  // Terms 0.3 written 20 December 2026; 20 December + 14 days = 3 January 2027. Privacy 0.9
  // applies the day it was written, 20 December 2026.
  const on20 = new Date("2026-12-20T12:00:00Z");
  const on2Jan = new Date("2027-01-02T12:00:00Z");
  const on3Jan = new Date("2027-01-03T12:00:00Z");

  it("records the newest pages, terms 0.3 and privacy 0.9", () => {
    const pages = PAGES_BEFORE_AI_ANSWERS;
    expect(newestPair(pages)).toEqual({ termsVersion: "0.3", privacyNoticeVersion: "0.9" });
    expect(inForcePair(on20, pages)).toEqual({ termsVersion: "0.1", privacyNoticeVersion: "0.9" });
    expect(inForcePair(on2Jan, pages)).toEqual({
      termsVersion: "0.2",
      privacyNoticeVersion: "0.9",
    });
    expect(inForcePair(on3Jan, pages)).toEqual({
      termsVersion: "0.3",
      privacyNoticeVersion: "0.9",
    });
  });

  it("on 20 December asks someone who agreed under privacy 0.8 only to read privacy 0.9", async () => {
    const { service } = onPlusPages([row("u1", "0.2", "0.8", "2026-12-11T09:00:00Z")]);
    expect(await service.hasAgreedToTermsInForce("u1", on20)).toBe(false);
    const status = await service.status("u1", on20);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({ version: "0.2", changed: false });
    expect(status.privacyNotice).toEqual({
      version: "0.9",
      updated: "20 December 2026",
      effectiveFrom: "2026-12-20",
      path: "/privacy",
      changed: true,
    });
  });

  it("offers terms 0.3 early on 2 January without requiring it", async () => {
    const { service } = onPlusPages([row("u1", "0.2", "0.9", "2026-12-20T09:00:00Z")]);
    expect(await service.hasAgreedToTermsInForce("u1", on2Jan)).toBe(true);
    const status = await service.status("u1", on2Jan);
    expect(status).toMatchObject({ required: false, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({
      version: "0.3",
      effectiveFrom: "2027-01-03",
      changed: true,
    });
  });

  it("requires terms 0.3 from 3 January 2027, and accepts it", async () => {
    const made = onPlusPages([row("u1", "0.2", "0.9", "2026-12-20T09:00:00Z")]);
    expect(await made.service.hasAgreedToTermsInForce("u1", on3Jan)).toBe(false);
    const status = await made.service.status("u1", on3Jan);
    expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
    expect(status.terms).toMatchObject({ version: "0.3", changed: true });
    await expect(made.service.accept("u1", pairOf("0.2", "0.9"), on3Jan)).rejects.toThrow(
      TermsVersionMismatchError,
    );
    await made.service.accept("u1", pairOf("0.3", "0.9"), on3Jan);
    expect(made.builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.3",
      privacyNoticeVersionShown: "0.9",
    });
  });
});

/** A service on the pages before terms 0.5: terms 0.4 and privacy 0.13 newest, both from 5 January. */
function onLegalPages(rows: Array<Row>, pages = PAGES_WITH_AI_ANSWERS) {
  const made = serviceWith(rows);
  made.service.pages = pages;
  return made;
}

describe("TermsAcceptanceService with AI answers: terms 0.4 and privacy 0.13", () => {
  // Owner, 21 December 2026: terms 0.4 and privacy 0.10 both apply from 5 January 2027 (UK).
  // Privacy 0.11 (counting visits), 0.12 ("See plans") and 0.13 (number of children, both written 22
  // December) apply with them, so 0.10 to 0.12 never apply on their own and the pair to agree to is
  // terms 0.4 with privacy 0.13.
  // Terms 0.4 was written on 21 December: 21 December + 14 days = 4 January, so 5 January keeps
  // the 14 days' notice. Before it: terms 0.1 until 24 December, 0.2 from 25 December, 0.3 from 3
  // January; privacy 0.9 from 20 December. January is GMT, so UK midnight is UTC midnight.
  const on21 = new Date("2026-12-21T12:00:00Z");
  const on22 = new Date("2026-12-22T12:00:00Z");
  const on3Jan = new Date("2027-01-03T12:00:00Z");
  const on4JanLate = new Date("2027-01-04T23:59:50Z");
  const on5JanEarly = new Date("2027-01-05T00:00:05Z");
  const on5Jan = new Date("2027-01-05T12:00:00Z");

  it("has the newest pair 0.4 and 0.13, and the pair in force on each date", () => {
    expect(newestPair(PAGES_WITH_AI_ANSWERS)).toEqual({
      termsVersion: "0.4",
      privacyNoticeVersion: "0.13",
    });
    expect(inForcePair(on21, PAGES_WITH_AI_ANSWERS)).toEqual({
      termsVersion: "0.1",
      privacyNoticeVersion: "0.9",
    });
    expect(inForcePair(on3Jan, PAGES_WITH_AI_ANSWERS)).toEqual({
      termsVersion: "0.3",
      privacyNoticeVersion: "0.9",
    });
    expect(inForcePair(on4JanLate, PAGES_WITH_AI_ANSWERS)).toEqual({
      termsVersion: "0.3",
      privacyNoticeVersion: "0.9",
    });
    expect(inForcePair(on5JanEarly, PAGES_WITH_AI_ANSWERS)).toEqual({
      termsVersion: "0.4",
      privacyNoticeVersion: "0.13",
    });
  });

  describe("(a) someone who agreed to terms 0.3 with privacy 0.9 on 20 December", () => {
    it("before 5 January is not asked, and is offered 0.4 and 0.13 early", async () => {
      const { service } = onLegalPages([row("u1", "0.3", "0.9", "2026-12-20T09:00:00Z")]);
      for (const now of [on21, on3Jan, on4JanLate]) {
        expect(await service.hasAgreedToTermsInForce("u1", now)).toBe(true);
      }
      const status = await service.status("u1", on21);
      expect(status).toMatchObject({ required: false, agreed: false, firstTime: false });
      expect(status.terms).toEqual({
        version: "0.4",
        updated: "21 December 2026",
        effectiveFrom: "2027-01-05",
        path: "/terms",
        changed: true,
      });
      expect(status.privacyNotice).toEqual({
        version: "0.13",
        updated: "22 December 2026",
        effectiveFrom: "2027-01-05",
        path: "/privacy",
        changed: true,
      });
    });

    it("from 5 January is asked once, for 0.4 and 0.13 together, and a cached yes does not hide it", async () => {
      const made = onLegalPages([row("u1", "0.3", "0.9", "2026-12-20T09:00:00Z")]);
      // Cached ten seconds before UK midnight; fifteen seconds later the new pair is in force.
      expect(await made.service.hasAgreedToTermsInForce("u1", on4JanLate)).toBe(true);
      expect(await made.service.hasAgreedToTermsInForce("u1", on5JanEarly)).toBe(false);
      expect(made.count).toHaveBeenCalledTimes(2);
      const status = await made.service.status("u1", on5Jan);
      expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
      expect(status.terms).toMatchObject({ version: "0.4", changed: true });
      expect(status.privacyNotice).toMatchObject({ version: "0.13", changed: true });
      await expect(made.service.accept("u1", pairOf("0.3", "0.9"), on5Jan)).rejects.toThrow(
        TermsVersionMismatchError,
      );
      await made.service.accept("u1", pairOf("0.4", "0.13"), on5Jan);
      expect(made.builder.values).toHaveBeenCalledWith({
        userId: "u1",
        termsVersionAgreed: "0.4",
        privacyNoticeVersionShown: "0.13",
      });
    });

    it("who agreed to 0.4 and 0.13 early is never asked again on 5 January", async () => {
      const { service } = onLegalPages([
        row("u1", "0.3", "0.9", "2026-12-20T09:00:00Z"),
        row("u1", "0.4", "0.13", "2026-12-22T09:00:00Z"),
      ]);
      expect(await service.hasAgreedToTermsInForce("u1", on5JanEarly)).toBe(true);
      const status = await service.status("u1", on5Jan);
      expect(status).toMatchObject({ required: false, agreed: true });
      expect(status.terms.changed).toBe(false);
      expect(status.privacyNotice.changed).toBe(false);
    });
  });

  describe("(b) someone signing up on 22 December", () => {
    it("agrees to the newest pages, 0.4 and 0.13, which carry the text they read", async () => {
      const made = onLegalPages([]);
      const status = await made.service.status("u1", on22);
      expect(status).toMatchObject({ required: true, agreed: false, firstTime: true });
      expect(status.terms).toMatchObject({ version: "0.4", effectiveFrom: "2027-01-05" });
      expect(status.privacyNotice).toMatchObject({ version: "0.13", effectiveFrom: "2027-01-05" });
      // The pair in force (terms 0.1, privacy 0.9) is not what the screen shows them.
      await expect(made.service.accept("u1", pairOf("0.1", "0.9"), on22)).rejects.toThrow(
        TermsVersionMismatchError,
      );
      await made.service.accept("u1", pairOf("0.4", "0.13"), on22);
      expect(made.builder.values).toHaveBeenCalledWith({
        userId: "u1",
        termsVersionAgreed: "0.4",
        privacyNoticeVersionShown: "0.13",
      });
    });

    it("is then not asked again on 25 December, 3 January or 5 January", async () => {
      const { service } = onLegalPages([row("u1", "0.4", "0.13", "2026-12-22T12:00:00Z")]);
      for (const now of [
        on22,
        new Date("2026-12-25T00:00:05Z"),
        new Date("2027-01-03T00:00:05Z"),
        on5JanEarly,
      ]) {
        expect(await service.hasAgreedToTermsInForce("u1", now)).toBe(true);
      }
      expect(await service.status("u1", on5Jan)).toMatchObject({ required: false, agreed: true });
    });
  });

  describe("(c) someone who agreed to terms 0.2 with privacy 0.9, asked again on 3 January", () => {
    it("is asked for the newest pair, 0.4 and 0.13, the only text the pages carry", async () => {
      const made = onLegalPages([row("u1", "0.2", "0.9", "2026-12-20T09:00:00Z")]);
      expect(await made.service.hasAgreedToTermsInForce("u1", on3Jan)).toBe(false);
      const status = await made.service.status("u1", on3Jan);
      expect(status).toMatchObject({ required: true, agreed: false, firstTime: false });
      expect(status.terms).toMatchObject({
        version: "0.4",
        effectiveFrom: "2027-01-05",
        changed: true,
      });
      expect(status.privacyNotice).toMatchObject({ version: "0.13", changed: true });
      // Terms 0.3, in force, are words the screen cannot show them.
      await expect(made.service.accept("u1", pairOf("0.3", "0.9"), on3Jan)).rejects.toThrow(
        TermsVersionMismatchError,
      );
      await made.service.accept("u1", pairOf("0.4", "0.13"), on3Jan);
      expect(made.builder.values).toHaveBeenCalledWith({
        userId: "u1",
        termsVersionAgreed: "0.4",
        privacyNoticeVersionShown: "0.13",
      });
    });

    it("having agreed to 0.4 and 0.13 then, is not asked again on 5 January", async () => {
      const { service } = onLegalPages([
        row("u1", "0.2", "0.9", "2026-12-20T09:00:00Z"),
        row("u1", "0.4", "0.13", "2027-01-03T12:00:00Z"),
      ]);
      expect(await service.hasAgreedToTermsInForce("u1", on5JanEarly)).toBe(true);
    });

    it("once agreed to 0.3, is offered 0.4 and 0.13 early, and asked for them only from 5 January", async () => {
      const rows = [
        row("u1", "0.2", "0.9", "2026-12-20T09:00:00Z"),
        row("u1", "0.3", "0.9", "2027-01-03T12:00:00Z"),
      ];
      const { service } = onLegalPages(rows);
      expect(await service.hasAgreedToTermsInForce("u1", on4JanLate)).toBe(true);
      const early = await service.status("u1", on3Jan);
      expect(early).toMatchObject({ required: false, agreed: false });
      expect(early.terms).toMatchObject({ version: "0.4", changed: true });
      expect(early.privacyNotice).toMatchObject({ version: "0.13", changed: true });
      expect(await service.hasAgreedToTermsInForce("u1", on5JanEarly)).toBe(false);
      // Taking the early offer on 3 January means 5 January asks nothing.
      const tookIt = onLegalPages([...rows, row("u1", "0.4", "0.13", "2027-01-03T12:01:00Z")]);
      expect(await tookIt.service.hasAgreedToTermsInForce("u1", on5JanEarly)).toBe(true);
    });
  });
});

describe("TermsAcceptanceService with LEGAL_PAGES, for people who agreed before", () => {
  it.each(["2026-12-25", "2027-01-03", "2027-01-05", "2027-01-12"])(
    "on %s, someone on terms 0.1 is asked once, for the text the pages carry",
    async (day) => {
      const now = new Date(`${day}T12:00:00Z`);
      const rows = [row("u1", "0.1", "0.9", "2026-12-20T09:00:00Z")];
      const { service } = serviceWith(rows);
      service.pages = LEGAL_PAGES;
      const status = await service.status("u1", now);
      const newest = newestPair();
      expect(status).toMatchObject({ required: true, firstTime: false });
      expect(pairOf(status.terms.version, status.privacyNotice.version)).toEqual(newest);
      rows.push(row("u1", newest.termsVersion, newest.privacyNoticeVersion, now.toISOString()));
      expect(await service.hasAgreedToTermsInForce("u1", new Date("2027-01-12T12:00:00Z"))).toBe(
        true,
      );
    },
  );
});

describe("TermsAcceptanceService with LEGAL_PAGES: terms 0.14 and privacy 0.26", () => {
  // Terms 0.14 apply with 0.5 to 0.13 from 12 January 2027, a week after privacy 0.18 applies with 0.10 to 0.17: the
  // terms promise 14 days' notice. Privacy 0.26 (past pay and expense groups through AI apps) applies, with 0.19 to 0.25, with terms 0.14.
  const on5Jan = new Date("2027-01-05T12:00:00Z");
  const on11JanLate = new Date("2027-01-11T23:59:50Z");
  const on12Jan = new Date("2027-01-12T00:00:05Z");

  it("has the newest pair 0.14 and 0.26, both from 12 January", () => {
    expect(newestPair()).toEqual({ termsVersion: "0.14", privacyNoticeVersion: "0.26" });
    expect(inForcePair(on11JanLate)).toEqual({ termsVersion: "0.4", privacyNoticeVersion: "0.18" });
    expect(inForcePair(on12Jan)).toEqual({ termsVersion: "0.14", privacyNoticeVersion: "0.26" });
  });

  it("gives the screens 12 January as the start of terms 0.14 when it asks before then", async () => {
    // The screens say "They apply from 12 January 2027." from this date.
    const rows = [row("u1", "0.1", "0.9", "2026-12-20T09:00:00Z")];
    const { service } = onLegalPages(rows, [...LEGAL_PAGES]);
    const { terms } = await service.status("u1", new Date("2026-12-29T12:00:00Z"));
    expect(terms).toMatchObject({ version: "0.14", changed: true, effectiveFrom: "2027-01-12" });
  });

  it("asks someone on 0.4 and 0.18 again from 12 January, not before", async () => {
    const rows = [row("u1", "0.4", "0.18", "2027-01-05T09:00:00Z")];
    const { service } = onLegalPages(rows, [...LEGAL_PAGES]);
    expect(await service.hasAgreedToTermsInForce("u1", on11JanLate)).toBe(true);
    expect(await service.hasAgreedToTermsInForce("u1", on12Jan)).toBe(false);
  });

  it("asks nothing more, on 5 or 12 January, of someone who agreed to the new pair early", async () => {
    const rows = [row("u1", "0.14", "0.26", "2026-12-26T09:00:00Z")];
    const { service } = onLegalPages(rows, [...LEGAL_PAGES]);
    for (const now of [on5Jan, on12Jan]) {
      expect(await service.hasAgreedToTermsInForce("u1", now)).toBe(true);
    }
  });

  it("asks someone on 0.14 and 0.18 only about the notice, from 12 January", async () => {
    const made = onLegalPages(
      [row("u1", "0.14", "0.18", "2026-12-30T09:00:00Z")],
      [...LEGAL_PAGES],
    );
    expect(await made.service.hasAgreedToTermsInForce("u1", on5Jan)).toBe(true);
    expect(await made.service.hasAgreedToTermsInForce("u1", on11JanLate)).toBe(true);
    expect(await made.service.hasAgreedToTermsInForce("u1", on12Jan)).toBe(false);
    const status = await made.service.status("u1", on12Jan);
    expect(status.terms).toMatchObject({ version: "0.14", changed: false });
    expect(status.privacyNotice).toMatchObject({ version: "0.26", changed: true });
    await made.service.accept("u1", pairOf("0.14", "0.26"), on12Jan);
    expect(made.builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.14",
      privacyNoticeVersionShown: "0.26",
    });
  });

  it("asks someone who agreed to 0.6 and 0.14 early for the new notice from 5 January", async () => {
    const rows = [row("u1", "0.6", "0.14", "2026-12-23T09:00:00Z")];
    const { service } = onLegalPages(rows, [...LEGAL_PAGES]);
    expect(await service.hasAgreedToTermsInForce("u1", new Date("2027-01-04T23:59:50Z"))).toBe(
      true,
    );
    expect(await service.hasAgreedToTermsInForce("u1", on5Jan)).toBe(false);
  });

  it("keeps them on terms 0.6, agreed early, not 0.4 in force nor 0.14 newest", async () => {
    const made = onLegalPages([row("u1", "0.6", "0.14", "2026-12-23T09:00:00Z")], [...LEGAL_PAGES]);
    const status = await made.service.status("u1", on5Jan);
    expect(status.terms).toMatchObject({ version: "0.6", changed: false });
    expect(status.privacyNotice).toMatchObject({ version: "0.26", changed: true });
    await expect(made.service.accept("u1", pairOf("0.14", "0.26"), on5Jan)).rejects.toThrow(
      TermsVersionMismatchError,
    );
    await made.service.accept("u1", pairOf("0.6", "0.26"), on5Jan);
    expect(made.builder.values).toHaveBeenCalledWith({
      userId: "u1",
      termsVersionAgreed: "0.6",
      privacyNoticeVersionShown: "0.26",
    });
  });
});
