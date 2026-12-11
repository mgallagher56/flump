import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { AuthGate, AuthGateAnswers, AuthGateQuestions } from "../../auth/auth-gate";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { TermsAcceptanceService } from "./terms-acceptance.service";

/** What the gate uses of each dependency, so a test can pass plain stand-ins. */
interface AuthGateDataSource {
  query(sql: string, parameters: Array<unknown>): Promise<Array<AuthGateRow>>;
}
type AuthGateDeletion = Pick<AccountDeletionService, "erasedLookup" | "rememberErased">;
type AuthGateTerms = Pick<TermsAcceptanceService, "termsLookup" | "rememberAgreed">;

/** The one row the statement returns: a column per question asked. */
type AuthGateRow = { erased?: boolean; member?: boolean; termsAgreed?: boolean };

const NONE: AuthGateAnswers = { erased: false, member: false, termsAgreed: false };
/** An erased account answers nothing else: every caller stops at the erasure. */
const ERASED: AuthGateAnswers = { ...NONE, erased: true };

/**
 * The access questions every signed-in request asks (erased account, beta membership, terms
 * acceptance), answered in at most one database round trip. Each question is first answered from
 * what the process already knows, with the same rules as before:
 *
 * - erased: false when no tombstone key is configured, true when this process has seen the
 *   tombstone (AccountDeletionService's cache of positives). Never a cached "not erased", so an
 *   erasure is refused on the very next request.
 * - member: never cached, so a removed member is refused on their very next request.
 * - terms: agreed when a positive answer for the user and the pair of legal versions in force is
 *   still in TermsAcceptanceService's 30-second cache. Never a cached refusal.
 *
 * What is left goes into one SELECT of EXISTS clauses, each served by its table's key, so a
 * request reads one snapshot instead of making up to three round trips. A known erasure answers
 * alone: every caller stops there. A failed read throws; the caller fails closed.
 */
@Injectable()
export class AuthGateService implements AuthGate {
  constructor(
    @Inject(DataSource) private readonly dataSource: AuthGateDataSource,
    @Inject(AccountDeletionService) private readonly deletion: AuthGateDeletion,
    @Inject(TermsAcceptanceService) private readonly terms: AuthGateTerms,
  ) {}

  async answer(
    userId: string,
    ask: AuthGateQuestions,
    now: Date = new Date(),
  ): Promise<AuthGateAnswers> {
    const answers: AuthGateAnswers = { ...NONE };
    const clauses: Array<string> = [];
    const params: Array<unknown> = [];
    const param = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };

    if (ask.erased) {
      const erased = this.deletion.erasedLookup(userId);
      if ("erased" in erased) {
        if (erased.erased) {
          return { ...ERASED };
        }
      } else {
        clauses.push(
          `EXISTS (SELECT 1 FROM "account_deletion_tombstones" WHERE "subject_hash" = ${param(erased.subjectHash)}) AS "erased"`,
        );
      }
    }
    // The user id is a parameter once, shared by the clauses keyed on it.
    let user: string | undefined;
    const userParam = () => (user ??= param(userId));
    if (ask.member && userId) {
      clauses.push(
        `EXISTS (SELECT 1 FROM "beta_members" WHERE "user_id" = ${userParam()} AND "removed_at" IS NULL) AS "member"`,
      );
    }
    if (ask.terms) {
      const terms = this.terms.termsLookup(userId, now);
      if ("agreed" in terms) {
        answers.termsAgreed = true;
      } else {
        clauses.push(
          `EXISTS (SELECT 1 FROM "terms_acceptances" WHERE "user_id" = ${userParam()}` +
            ` AND "terms_version" = ANY(${param(terms.termsVersions)}::varchar[])` +
            ` AND "privacy_notice_version" = ANY(${param(terms.privacyNoticeVersions)}::varchar[])) AS "termsAgreed"`,
        );
      }
    }
    if (clauses.length === 0) {
      return answers;
    }

    const [row] = await this.dataSource.query(`SELECT ${clauses.join(",\n       ")}`, params);
    if (row?.erased === true) {
      this.deletion.rememberErased(userId);
      return { ...ERASED };
    }
    answers.member = row?.member === true;
    if (row?.termsAgreed === true) {
      answers.termsAgreed = true;
      this.terms.rememberAgreed(userId, now);
    }
    return answers;
  }
}
