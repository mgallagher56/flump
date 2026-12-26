import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { WorkOS } from "@workos-inc/node";
import type { User } from "@workos-inc/node";
import { z } from "zod";
import { safeErrorSummary } from "../common/log-safe";

/**
 * Port decoupling user identity operations from third-party auth SDKs.
 */
export interface UserIdentityAdapter {
  updateName(userId: string, firstName?: string, lastName?: string): Promise<void>;
  /** Returns the user's own email from the identity provider, or null if unknown. */
  getUserEmail(userId: string): Promise<string | null>;
  /**
   * The user's email and name (first and last joined, null when neither is set) from the identity
   * provider, or null when the user is unknown (404) or no client is configured. Throws on any
   * other failure.
   */
  getUserContact(userId: string): Promise<UserContact | null>;
  /**
   * The address this user signs in with, only if they have verified it: an unverified one may
   * belong to someone else. Null as for getUserEmail; throws when the provider cannot answer.
   */
  getVerifiedEmail(userId: string): Promise<string | null>;
  sendPasswordReset(email: string): Promise<void>;
  /**
   * Has the provider email a one-time code to `newEmail`. Nothing changes until
   * `confirmEmailChange`. Throws `EmailChangeRefusedError` when the provider will not use the
   * address, and anything else when it could not answer.
   */
  startEmailChange(userId: string, newEmail: string): Promise<{ expiresAt: string | null }>;
  /**
   * Makes the change the code was sent for, and resolves with the address now held (the provider
   * marks it verified). Throws `EmailChangeRefusedError` for a wrong or expired code, and anything
   * else when the provider could not answer, so the change may or may not have been made.
   */
  confirmEmailChange(userId: string, code: string): Promise<string>;
  /**
   * Permanently deletes the login (BE-04). Resolves when the user is gone, including when the
   * provider says it was already gone (404), so a retry is safe. Throws on any other failure.
   * Deleting the WorkOS user also ends its WorkOS sessions.
   */
  deleteUser(userId: string): Promise<void>;
  /**
   * Ends one WorkOS session (sign-out from the mobile app, E12 S2b). Resolves when the session is
   * ended, including when the provider says it is already gone (404), so a repeat is safe. Throws
   * on any other failure, and when no WorkOS client is configured.
   */
  revokeSession(sessionId: string): Promise<void>;
  endOtherSessions(userId: string, keepSessionId: string, startedBefore?: Date): Promise<void>;
  /**
   * Ends every authorization the user gave one app connected through sign-in (OAuth), by the app's
   * client id: its consent and refresh tokens go, so its next sign-in is a new authorization.
   * Resolves when nothing is left, including when the provider knows none (404), so a repeat is
   * safe. Throws on any other failure, and when no WorkOS client is configured.
   */
  endAppAuthorizations(userId: string, clientId: string): Promise<void>;
  finishesAiAppSignIns(): boolean;
  finishAiAppSignIn(externalAuthId: string, person: AiAppSignInPerson): Promise<string>;
  deleteAiAppSignInPerson(id: string): Promise<void>;
}

export interface AiAppSignInPerson {
  id: string;
  email: string;
}

export class AiAppSignInEndedError extends Error {
  override readonly name = "AiAppSignInEndedError";
  constructor(readonly status: number) {
    super(`AI app sign-in ended: ${status}`);
  }
}

/** The provider answered no: the address cannot be used, or the code is wrong or has expired. */
export class EmailChangeRefusedError extends Error {
  override readonly name = "EmailChangeRefusedError";
  constructor() {
    super("Email change refused");
  }
}

/** What a refusal of the request itself answers with. 401, 403 and 429 are not about the person. */
const REFUSED_STATUSES: ReadonlySet<unknown> = new Set([400, 404, 409, 422]);

const ENDED_SIGN_IN_STATUSES: ReadonlySet<unknown> = new Set([400, 404, 410]);

const SignInFinished = z.object({ redirect_uri: z.string().min(1) });
const EmailChangeStarted = z.object({ expires_at: z.string().nullish() });
const EmailChangeConfirmed = z.object({ user: z.object({ email: z.string().min(1) }) });

/**
 * True for the provider's "no such user" or "no such session" answer, which a retried deletion or
 * sign-out treats as done.
 */
function isIdentityNotFound(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }
  return (
    ("status" in err && err.status === 404) || ("name" in err && err.name === "NotFoundException")
  );
}

export const USER_IDENTITY_ADAPTER = "USER_IDENTITY_ADAPTER";

/** A person's contact details as the identity provider holds them. Personal data: never logged. */
export interface UserContact {
  email: string;
  name: string | null;
}

/** First and last name joined with a space; null when both are blank. */
export function joinName(first?: string | null, last?: string | null): string | null {
  const name = [first, last]
    .flatMap((part) => {
      const trimmed = part?.trim() ?? "";
      return trimmed ? [trimmed] : [];
    })
    .join(" ");
  return name || null;
}

const END_AUTHORIZATIONS_TIMEOUT_MS = 4000;

/**
 * Production adapter communicating with WorkOS.
 */
@Injectable()
export class WorkOSIdentityAdapter implements UserIdentityAdapter {
  private readonly logger = new Logger(WorkOSIdentityAdapter.name);
  private client: WorkOS | null = null;
  /**
   * For ending an app's authorizations: one attempt, stopped after END_AUTHORIZATIONS_TIMEOUT_MS.
   * The call names only the user and the app, so one retried or left running could land after the
   * person signed in again and end that new authorization.
   */
  private singleAttemptClient: WorkOS | null = null;
  private aiAppClient: WorkOS | null = null;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>("WORKOS_API_KEY");
    if (apiKey) {
      this.client = new WorkOS(apiKey);
      this.singleAttemptClient = new WorkOS(apiKey, {
        timeout: END_AUTHORIZATIONS_TIMEOUT_MS,
        maxRetries: 0,
      });
    }
    const aiAppKey = this.configService.get<string>("MCP_OAUTH_SIGN_IN_API_KEY");
    if (aiAppKey) {
      this.aiAppClient = new WorkOS(aiAppKey, {
        timeout: END_AUTHORIZATIONS_TIMEOUT_MS,
        maxRetries: 0,
      });
    }
  }

  async updateName(userId: string, firstName?: string, lastName?: string): Promise<void> {
    if (!this.client) {
      return;
    }
    try {
      await this.client.userManagement.updateUser({
        userId,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
      });
    } catch (error) {
      this.logger.warn(`WorkOS name sync warning: ${safeErrorSummary(error)}`);
    }
  }

  async getUserEmail(userId: string): Promise<string | null> {
    return (await this.readUser(userId))?.email ?? null;
  }

  async getUserContact(userId: string): Promise<UserContact | null> {
    const user = await this.readUser(userId);
    return user?.email
      ? { email: user.email, name: joinName(user.firstName, user.lastName) }
      : null;
  }

  async getVerifiedEmail(userId: string): Promise<string | null> {
    const user = await this.readUser(userId);
    return user?.emailVerified ? user.email : null;
  }

  /** The WorkOS user, or null without a client or when WorkOS does not know the id. */
  private async readUser(userId: string): Promise<User | null> {
    if (!this.client) {
      return null;
    }
    try {
      return await this.client.userManagement.getUser(userId);
    } catch (error: unknown) {
      if (isIdentityNotFound(error)) {
        return null;
      }
      throw error;
    }
  }

  /**
   * VERIFY BY TRIGGERING A RESET: @workos-inc/node 12.2.0 exposes only
   * `createPasswordReset({ email })` (POST /user_management/password_reset). WorkOS
   * documents it as creating a one-time token plus `password_reset_url`; there is no
   * SDK "send reset email" call. Whether WorkOS also emails the user must be confirmed
   * by triggering a reset against the real environment (see docs/security/owner-steps.md).
   * If it does not, the returned URL must be emailed by our own mailer.
   */
  async sendPasswordReset(email: string): Promise<void> {
    if (!this.client) {
      throw new Error("WorkOS client not configured");
    }
    await this.client.userManagement.createPasswordReset({ email });
  }

  async startEmailChange(userId: string, newEmail: string): Promise<{ expiresAt: string | null }> {
    const body = { new_email: newEmail };
    const started = await this.emailChange(userId, "send", body, EmailChangeStarted);
    return { expiresAt: started.expires_at ?? null };
  }

  async confirmEmailChange(userId: string, code: string): Promise<string> {
    const { user } = await this.emailChange(userId, "confirm", { code }, EmailChangeConfirmed);
    return user.email;
  }

  /**
   * `POST /user_management/users/{id}/email_change/{send,confirm}`
   * (https://workos.com/docs/authkit/email-changes). The installed SDK has no method for either.
   * Never retried here: a second send emails a second code, and a second confirm of a code that
   * worked is refused.
   */
  private async emailChange<T>(
    userId: string,
    step: "send" | "confirm",
    body: Record<string, string>,
    answer: z.ZodType<T>,
  ): Promise<T> {
    if (!this.client) {
      throw new Error("WorkOS client not configured");
    }
    try {
      const { data } = await this.client.post<unknown>(
        `/user_management/users/${encodeURIComponent(userId)}/email_change/${step}`,
        body,
        { maxRetries: 0 },
      );
      return answer.parse(data);
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        REFUSED_STATUSES.has(error.status)
      ) {
        throw new EmailChangeRefusedError();
      }
      throw error;
    }
  }

  async deleteUser(userId: string): Promise<void> {
    if (!this.client) {
      throw new Error("WorkOS client not configured");
    }
    try {
      await this.client.userManagement.deleteUser(userId);
    } catch (error: unknown) {
      if (isIdentityNotFound(error)) {
        return;
      }
      throw error;
    }
  }

  /**
   * Throws without a client, like deleteUser: ending a session must really happen. The dev setup
   * never gets here, since the dev-bypass user carries no session id.
   */
  async revokeSession(sessionId: string): Promise<void> {
    if (!this.client) {
      throw new Error("WorkOS client not configured");
    }
    try {
      await this.client.userManagement.revokeSession({ sessionId });
    } catch (error: unknown) {
      if (isIdentityNotFound(error)) {
        return;
      }
      throw error;
    }
  }

  async endOtherSessions(
    userId: string,
    keepSessionId: string,
    startedBefore?: Date,
  ): Promise<void> {
    if (!this.client) {
      throw new Error("WorkOS client not configured");
    }
    const pages = await this.client.userManagement.listSessions(userId);
    const sessions = await pages.autoPagination();
    const others = sessions.filter(
      (s) =>
        s.status === "active" &&
        s.id !== keepSessionId &&
        (!startedBefore || new Date(s.createdAt).getTime() < startedBefore.getTime()),
    );
    const ended = await Promise.allSettled(others.map((s) => this.revokeSession(s.id)));
    const failed = ended.find((result) => result.status === "rejected");
    if (failed) {
      throw failed.reason;
    }
  }

  async endAppAuthorizations(userId: string, clientId: string): Promise<void> {
    if (!this.singleAttemptClient) {
      throw new Error("WorkOS client not configured");
    }
    try {
      await this.singleAttemptClient.userManagement.deleteAuthorizedApplication(userId, clientId);
    } catch (error: unknown) {
      if (isIdentityNotFound(error)) {
        this.logger.warn("WorkOS knew no authorization to end for this user and app");
        return;
      }
      throw error;
    }
  }

  finishesAiAppSignIns(): boolean {
    return this.aiAppClient !== null;
  }

  async finishAiAppSignIn(externalAuthId: string, person: AiAppSignInPerson): Promise<string> {
    const client = this.requireAiAppClient();
    try {
      const { data } = await client.post<unknown>("/authkit/oauth2/complete", {
        external_auth_id: externalAuthId,
        user: { id: person.id, email: person.email },
      });
      return SignInFinished.parse(data).redirect_uri;
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        ENDED_SIGN_IN_STATUSES.has(error.status)
      ) {
        throw new AiAppSignInEndedError(Number(error.status));
      }
      throw error;
    }
  }

  async deleteAiAppSignInPerson(id: string): Promise<void> {
    const { userManagement } = this.requireAiAppClient();
    try {
      await userManagement.deleteUser((await userManagement.getUserByExternalId(id)).id);
    } catch (error: unknown) {
      if (!isIdentityNotFound(error)) {
        throw error;
      }
    }
  }

  private requireAiAppClient(): WorkOS {
    if (!this.aiAppClient) {
      throw new Error("No WorkOS environment for AI app sign-ins");
    }
    return this.aiAppClient;
  }
}

/**
 * In-memory test fake adapter for deterministic, hermetic tests.
 */
export class InMemoryIdentityAdapter implements UserIdentityAdapter {
  public updatedNames: Array<{ userId: string; firstName?: string; lastName?: string }> = [];
  public emails = new Map<string, string>();
  /** Users whose address is not verified. */
  public unverified = new Set<string>();
  public resetEmails: Array<string> = [];
  public deletedUsers: Array<string> = [];
  /** Set to make the next deleteUser calls fail (simulates a WorkOS outage). */
  public deleteFailure: Error | null = null;
  public revokedSessions: Array<string> = [];
  /** Set to make the next revokeSession calls fail (simulates a WorkOS outage). */
  public revokeFailure: Error | null = null;
  public endedAuthorizations: Array<{ userId: string; clientId: string }> = [];
  /** Set to make the next endAppAuthorizations calls fail (simulates a WorkOS outage). */
  public endAuthorizationsFailure: Error | null = null;

  public aiAppSignIns = false;
  public finishedSignIns: Array<{ externalAuthId: string; person: AiAppSignInPerson }> = [];
  public finishSignInFailure: Error | null = null;
  public signInRedirect = "https://signin.example.test/continue";
  public deletedSignInPeople: Array<string> = [];
  public deleteSignInPersonFailure: Error | null = null;

  finishesAiAppSignIns(): boolean {
    return this.aiAppSignIns;
  }

  async finishAiAppSignIn(externalAuthId: string, person: AiAppSignInPerson): Promise<string> {
    if (this.finishSignInFailure) {
      throw this.finishSignInFailure;
    }
    this.finishedSignIns.push({ externalAuthId, person });
    return this.signInRedirect;
  }

  async deleteAiAppSignInPerson(id: string): Promise<void> {
    if (this.deleteSignInPersonFailure) {
      throw this.deleteSignInPersonFailure;
    }
    this.deletedSignInPeople.push(id);
  }

  async endAppAuthorizations(userId: string, clientId: string): Promise<void> {
    if (this.endAuthorizationsFailure) {
      throw this.endAuthorizationsFailure;
    }
    this.endedAuthorizations.push({ userId, clientId });
  }

  public endedOtherSessions: Array<{ userId: string; keep: string; startedBefore?: Date }> = [];

  async endOtherSessions(
    userId: string,
    keepSessionId: string,
    startedBefore?: Date,
  ): Promise<void> {
    this.endedOtherSessions.push({ userId, keep: keepSessionId, startedBefore });
  }

  async updateName(userId: string, firstName?: string, lastName?: string): Promise<void> {
    this.updatedNames.push({ userId, firstName, lastName });
  }

  async getUserEmail(userId: string): Promise<string | null> {
    return this.emails.get(userId) ?? null;
  }

  /** Names by user id, read with `emails` by getUserContact. */
  public names = new Map<string, string>();

  async getUserContact(userId: string): Promise<UserContact | null> {
    const email = this.emails.get(userId);
    return email ? { email, name: this.names.get(userId) ?? null } : null;
  }

  async getVerifiedEmail(userId: string): Promise<string | null> {
    return this.unverified.has(userId) ? null : this.getUserEmail(userId);
  }

  async sendPasswordReset(email: string): Promise<void> {
    this.resetEmails.push(email);
  }

  /** The change each user has a code for. Any code but `EMAIL_CHANGE_CODE` is refused. */
  public pendingEmails = new Map<string, string>();
  public static readonly EMAIL_CHANGE_CODE = "123456";
  /** Set to make the next email change calls fail. */
  public emailChangeFailure: Error | null = null;

  async startEmailChange(userId: string, newEmail: string): Promise<{ expiresAt: string | null }> {
    if (this.emailChangeFailure) {
      throw this.emailChangeFailure;
    }
    this.pendingEmails.set(userId, newEmail);
    return { expiresAt: "2026-12-23T14:00:00.000Z" };
  }

  async confirmEmailChange(userId: string, code: string): Promise<string> {
    if (this.emailChangeFailure) {
      throw this.emailChangeFailure;
    }
    const pending = this.pendingEmails.get(userId);
    if (!pending || code !== InMemoryIdentityAdapter.EMAIL_CHANGE_CODE) {
      throw new EmailChangeRefusedError();
    }
    this.pendingEmails.delete(userId);
    this.emails.set(userId, pending);
    return pending;
  }

  async deleteUser(userId: string): Promise<void> {
    if (this.deleteFailure) {
      throw this.deleteFailure;
    }
    this.deletedUsers.push(userId);
  }

  async revokeSession(sessionId: string): Promise<void> {
    if (this.revokeFailure) {
      throw this.revokeFailure;
    }
    this.revokedSessions.push(sessionId);
  }
}
