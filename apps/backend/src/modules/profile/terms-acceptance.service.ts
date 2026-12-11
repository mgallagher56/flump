import type { LegalDocumentStatus, TermsStatusResponse } from "@flump/api-contract";
import {
  LEGAL_PAGES,
  pageIn,
  versionInEffect,
  versionsAtLeastInEffect,
} from "@flump/business-details";
import type { AcceptanceDocument, LegalPage, LegalPageVersion } from "@flump/business-details";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In } from "typeorm";
import type { InsertResult, QueryDeepPartialEntity, Repository } from "typeorm";
import { TermsAcceptance } from "../../entities/terms-acceptance.entity";

/** At most this many positive results are cached per process; the oldest go first. */
const CACHE_LIMIT = 10_000;
/** How long a positive result is trusted before the table is read again. */
export const AGREED_CACHE_MS = 30_000;

/** The insert `accept` builds inside its transaction: the chain it calls, and the result it reads. */
export interface TermsAcceptanceInsert {
  into(target: typeof TermsAcceptance): TermsAcceptanceInsert;
  values(values: QueryDeepPartialEntity<TermsAcceptance>): TermsAcceptanceInsert;
  orIgnore(): TermsAcceptanceInsert;
  execute(): Promise<Pick<InsertResult, "raw">>;
}

/** The transaction manager `accept` writes through. */
export interface TermsAcceptanceManager {
  createQueryBuilder(): { insert(): TermsAcceptanceInsert };
}

/** What the service uses of its repository: two reads, and a transaction for the insert. */
export type TermsAcceptanceRepo = Pick<Repository<TermsAcceptance>, "count" | "find"> & {
  manager: { transaction<R>(work: (manager: TermsAcceptanceManager) => Promise<R>): Promise<R> };
};

export interface LegalVersionPair {
  termsVersion: string;
  privacyNoticeVersion: string;
}

/** The newest version of each page: what a person may agree to early, before it is in force. */
export function newestPair(pages: ReadonlyArray<LegalPage> = LEGAL_PAGES): LegalVersionPair {
  return {
    termsVersion: pageIn(pages, "terms").version,
    privacyNoticeVersion: pageIn(pages, "privacy").version,
  };
}

/**
 * The version of each page in force on this UK date: the terms a person must have agreed to and
 * the privacy notice they must have been shown. Read from the server's clock, never the client's.
 */
export function inForcePair(
  now: Date,
  pages: ReadonlyArray<LegalPage> = LEGAL_PAGES,
): LegalVersionPair {
  return {
    termsVersion: versionInEffect("terms", now, pages).version,
    privacyNoticeVersion: versionInEffect("privacy", now, pages).version,
  };
}

const samePair = (a: LegalVersionPair, b: LegalVersionPair): boolean =>
  a.termsVersion === b.termsVersion && a.privacyNoticeVersion === b.privacyNoticeVersion;

/**
 * `accept` refuses the pair sent: it is not the one the acceptance screen shows this person now,
 * so they may not have read it. The controller answers 409 `terms_version_mismatch`.
 */
export class TermsVersionMismatchError extends Error {
  constructor() {
    super("terms_version_mismatch");
    this.name = "TermsVersionMismatchError";
  }
}

/**
 * Terms acceptance: whether a person has agreed to the terms of use in force (with the privacy
 * notice in force shown), and recording that they have. Versions come from `LEGAL_PAGES`
 * (`@flump/business-details`), the one home of the legal pages' versions.
 *
 * The two pages change on their own dates: a new privacy notice applies when published, a new
 * terms version 14 days later (the notice the terms promise). So a person who agreed before and
 * must agree again is asked for the pair in force, never for terms not yet in force. Once they
 * have agreed to that, a newer pair is offered early. A person agreeing for the first time is
 * shown the newest pair, the text the legal pages carry. An early agreement counts: someone who
 * agreed early is not asked again when it comes into force.
 *
 * The AuthGuard asks whether a person has agreed on every authenticated request, through the
 * AuthGate (`termsLookup`, one clause of its single statement, served by the table's primary key).
 * Only a positive answer is cached, for 30 seconds, keyed by the user and the pair in force, so a
 * version coming into force (a new pair) is never answered from the cache, and a refusal is never
 * cached. Erasure is caught by the guard's erased-account
 * check before this one, so a cached "agreed" cannot outlive the account; the time limit covers a
 * row removed by hand.
 */
@Injectable()
export class TermsAcceptanceService {
  /** Positive results only, keyed by user and the pair in force, with when each stops counting. */
  private readonly agreed = new Map<string, number>();
  /** The legal pages and their versions. A test may set another list (a version coming up). */
  pages: ReadonlyArray<LegalPage> = LEGAL_PAGES;

  constructor(
    @InjectRepository(TermsAcceptance)
    private readonly repository: TermsAcceptanceRepo,
  ) {}

  /** The cache key: the user and the pair in force, so a new pair is never answered from it. */
  private agreedKey(userId: string, now: Date): string {
    const inForce = inForcePair(now, this.pages);
    return `${userId}\u0000${inForce.termsVersion}\u0000${inForce.privacyNoticeVersion}`;
  }

  /**
   * The terms question answered without a read where it can be: agreed when a positive answer for
   * the pair in force is still cached. Otherwise the versions of each page that satisfy the ones in
   * force (an early agreement counts), for a caller that folds the read into a statement of its own
   * (the AuthGate) and reports an agreement with `rememberAgreed`.
   */
  termsLookup(
    userId: string,
    now: Date,
  ): { agreed: true } | { termsVersions: Array<string>; privacyNoticeVersions: Array<string> } {
    const key = this.agreedKey(userId, now);
    const until = this.agreed.get(key);
    if (until !== undefined && until > now.getTime()) {
      return { agreed: true };
    }
    this.agreed.delete(key);
    return {
      termsVersions: versionsAtLeastInEffect("terms", now, this.pages),
      privacyNoticeVersions: versionsAtLeastInEffect("privacy", now, this.pages),
    };
  }

  /** Caches a positive answer for 30 seconds; a refusal is never cached. */
  rememberAgreed(userId: string, now: Date): void {
    if (this.agreed.size >= CACHE_LIMIT) {
      const oldest = this.agreed.keys().next().value;
      if (oldest !== undefined) {
        this.agreed.delete(oldest);
      }
    }
    this.agreed.set(this.agreedKey(userId, now), now.getTime() + AGREED_CACHE_MS);
  }

  async hasAgreedToTermsInForce(userId: string, now: Date = new Date()): Promise<boolean> {
    const lookup = this.termsLookup(userId, now);
    if ("agreed" in lookup) {
      return true;
    }
    // Throws on a failed read.
    const count = await this.repository.count({
      where: {
        userId,
        termsVersionAgreed: In(lookup.termsVersions),
        privacyNoticeVersionShown: In(lookup.privacyNoticeVersions),
      },
    });
    if (count === 0) {
      return false;
    }
    this.rememberAgreed(userId, now);
    return true;
  }

  /**
   * What the acceptance screen shows this person now, and so the pair an agreement records.
   * - Not required (they have agreed to the pair in force): the newest versions, which they may
   *   agree to early.
   * - First time (no agreement recorded): the newest versions. The legal pages carry only the
   *   newest text, so that is what they can read; it satisfies the pair in force (agreed early).
   * - Required, having agreed before: for each page, the newest version they have already agreed
   *   to (or been shown) that satisfies the one in force, otherwise the one in force. Never terms
   *   not yet in force that they have not agreed to: a new privacy notice applies at once, so they
   *   read it and carry on under the terms they agreed to, and new terms wait for their date.
   */
  private async offer(
    userId: string,
    now: Date,
  ): Promise<{
    rows: Array<TermsAcceptance>;
    required: boolean;
    terms: LegalPageVersion;
    privacy: LegalPageVersion;
  }> {
    const rows = await this.repository.find({
      where: { userId },
      order: { acceptedAt: "DESC" },
    });
    const required = !(await this.hasAgreedToTermsInForce(userId, now));
    const shown = (key: AcceptanceDocument, recorded: ReadonlyArray<string>): LegalPageVersion => {
      const history = pageIn(this.pages, key).history;
      const satisfying = versionsAtLeastInEffect(key, now, this.pages);
      const version =
        required && rows.length > 0
          ? (satisfying.find((candidate) => recorded.includes(candidate)) ?? satisfying.at(-1))
          : history[0]?.version;
      const entry = history.find((candidate) => candidate.version === version);
      if (!entry) {
        throw new Error(`Legal page ${key} has no version`);
      }
      return entry;
    };
    return {
      rows,
      required,
      terms: shown(
        "terms",
        rows.map((row) => row.termsVersionAgreed),
      ),
      privacy: shown(
        "privacy",
        rows.map((row) => row.privacyNoticeVersionShown),
      ),
    };
  }

  /**
   * What GET /user-profile/terms-acceptance answers. `terms` and `privacyNotice` are the versions
   * the acceptance screen shows and an agreement records (`offer`).
   */
  async status(userId: string, now: Date = new Date()): Promise<TermsStatusResponse> {
    const { rows, required, terms, privacy } = await this.offer(userId, now);
    const newest = newestPair(this.pages);
    const latest = rows[0];
    const agreed = rows.some(
      (row) =>
        row.termsVersionAgreed === newest.termsVersion &&
        row.privacyNoticeVersionShown === newest.privacyNoticeVersion,
    );
    const document = (
      key: AcceptanceDocument,
      shown: LegalPageVersion,
      last: string | undefined,
    ): LegalDocumentStatus => ({
      version: shown.version,
      updated: shown.updated,
      effectiveFrom: shown.effectiveFrom,
      path: pageIn(this.pages, key).path,
      changed: last !== undefined && last !== shown.version,
    });
    return {
      required,
      agreed,
      firstTime: rows.length === 0,
      terms: document("terms", terms, latest?.termsVersionAgreed),
      privacyNotice: document("privacy", privacy, latest?.privacyNoticeVersionShown),
    };
  }

  /**
   * Records an agreement to the pair sent, only if it is the pair the acceptance screen shows this
   * person now (`offer`), by the server's date. Anything else throws `TermsVersionMismatchError`
   * and writes nothing: a version no longer or not yet offered, a mixed pair, the pair in force
   * from someone shown a newer one, or terms not yet in force from someone required to agree to
   * the terms in force (each records what they were not shown).
   *
   * Idempotent: the primary key is the user and the pair, so a repeat (or a concurrent double
   * submit) writes nothing. The insert runs in a transaction, inside the user-data write fence like
   * every write of a signed-in request, so it cannot recreate a row during an erasure.
   */
  async accept(
    userId: string,
    sent: LegalVersionPair,
    now: Date = new Date(),
  ): Promise<LegalVersionPair & { recorded: boolean }> {
    const offered = await this.offer(userId, now);
    const shown = {
      termsVersion: offered.terms.version,
      privacyNoticeVersion: offered.privacy.version,
    };
    if (!samePair(sent, shown)) {
      throw new TermsVersionMismatchError();
    }
    // In a transaction, so the user-data write fence takes its lock first (it refuses a bare insert
    // into a user table during a signed-in request).
    const result = await this.repository.manager.transaction((manager) =>
      manager
        .createQueryBuilder()
        .insert()
        .into(TermsAcceptance)
        .values({
          userId,
          termsVersionAgreed: shown.termsVersion,
          privacyNoticeVersionShown: shown.privacyNoticeVersion,
        })
        .orIgnore()
        .execute(),
    );
    const recorded = (result.raw as Array<unknown>).length > 0;
    return { ...shown, recorded };
  }
}
