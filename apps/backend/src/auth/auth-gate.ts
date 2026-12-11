import { ServiceUnavailableException } from "@nestjs/common";

/**
 * What a caller asks the AuthGate about a signed-in user. Ask only what a decision needs: the
 * AuthGuard leaves out the beta when the env already allows the user (or the route is marked
 * AllowUninvited), and the terms on a route marked AllowWithoutTerms.
 */
export interface AuthGateQuestions {
  /** Was the account erased (a tombstone exists)? */
  erased: boolean;
  /** Is the user an active member of the invite-only beta (a beta_members row, not removed)? */
  member: boolean;
  /** Has the user agreed to the terms of use in force (with the privacy notice in force shown)? */
  terms: boolean;
}

/** The answers. A question not asked is answered false. */
export interface AuthGateAnswers {
  erased: boolean;
  member: boolean;
  termsAgreed: boolean;
}

/**
 * Port for the per-request access questions (erased account, beta membership, terms acceptance),
 * answered together in at most one database round trip. Provided by ProfileModule (AuthGateService), so the auth
 * layer does not depend on the database. A failed read throws: callers must never treat it as a
 * pass.
 */
export interface AuthGate {
  answer(userId: string, ask: AuthGateQuestions, now?: Date): Promise<AuthGateAnswers>;
}

export const AUTH_GATE = "AUTH_GATE";

/**
 * The access questions could not be answered (database down, or the gate is not wired): fail
 * closed, and tell the client to try again.
 */
export const accessCheckUnavailableException = () =>
  new ServiceUnavailableException({
    code: "service_unavailable",
    message: "The service is busy. Please try again shortly.",
  });
