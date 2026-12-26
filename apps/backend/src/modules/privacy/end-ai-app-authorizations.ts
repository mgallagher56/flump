import { randomInt } from "node:crypto";
import { Logger } from "@nestjs/common";
import { In, IsNull, Not } from "typeorm";
import type { Repository } from "typeorm";
import { safeErrorSummary } from "../../common/log-safe";
import type { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";

const logger = new Logger("AiAppAuthorizations");

interface Deps {
  connections: Pick<Repository<McpOAuthConnection>, "find" | "update">;
  identity: Pick<UserIdentityAdapter, "endAppAuthorizations">;
}

/**
 * Ends, at WorkOS, the authorization behind each of the person's disconnected AI apps. A token's
 * `sid` is the id of the consent the person gave the app, and WorkOS reuses that consent on every
 * later sign-in, so without this a sign-in after a disconnect belongs to the disconnected
 * connection and is refused for good. Afterwards the next sign-in asks for consent again and is a
 * new connection that waits for approval.
 *
 * Call it after the rows are revoked and committed, outside any transaction: that revoke is what
 * protects the data, and this makes a network call. Never throws. A failure leaves
 * `authorization_ended_at` null: a refused call from a later sign-in tries again, and so does
 * `retryAiAppAuthorizations` about once a day until the record is deleted.
 *
 * An app with a connection that is not disconnected is left alone: WorkOS ends every authorization
 * of the app at once, so ending an old one would end the newer sign-in too. A sign-in whose app has
 * not called Flump yet has no row to see; if one is ended, the person signs in once more.
 */
export async function endRevokedAiAppAuthorizations(
  deps: Deps,
  userId: string,
  /**
   * One app only. `again` is a connection whose authorization turned out not to have ended, with the
   * time it was recorded as ended: it is ended again only if nobody has since.
   */
  only?: { clientId: string; again?: { id: string; endedAt: Date } },
): Promise<void> {
  try {
    const rows = await deps.connections.find({
      where: only
        ? { userId, signInId: IsNull(), clientId: only.clientId }
        : { userId, signInId: IsNull() },
      select: { id: true, clientId: true, revokedAt: true, authorizationEndedAt: true },
    });
    const live = new Set(rows.flatMap((r) => (r.revokedAt ? [] : [r.clientId])));
    const toEnd = new Map<string, Array<string>>();
    for (const row of rows) {
      const endedAt = row.authorizationEndedAt?.getTime();
      const again = row.id === only?.again?.id && endedAt === only.again.endedAt.getTime();
      if (!live.has(row.clientId) && (endedAt === undefined || again)) {
        toEnd.set(row.clientId, [...(toEnd.get(row.clientId) ?? []), row.id]);
      }
    }
    await Promise.all([...toEnd].map(([clientId, ids]) => endOne(deps, userId, clientId, ids)));
  } catch (error: unknown) {
    logger.warn(`AI app authorizations not read: ${safeErrorSummary(error)}`);
  }
}

/** The most people one retry covers, so a long WorkOS outage never turns into a burst of calls. */
const MAX_PEOPLE_PER_RETRY = 50;

/**
 * Tries again for disconnected apps whose authorization WorkOS has not confirmed as ended. The
 * retention job deletes a disconnected app's record after 90 days, and with it the only note that
 * this was still to do. In a random order, so the ones that cannot end yet never keep the rest
 * waiting. `stopped` is read before each person. Never throws.
 */
export async function retryAiAppAuthorizations(
  deps: Deps,
  stopped: () => boolean = () => false,
): Promise<void> {
  try {
    const rows = await deps.connections.find({
      where: { revokedAt: Not(IsNull()), authorizationEndedAt: IsNull(), signInId: IsNull() },
      select: { id: true, userId: true },
    });
    const people = [...new Set(rows.map((row) => row.userId))]
      .map((userId) => ({ userId, order: randomInt(2 ** 32) }))
      .sort((a, b) => a.order - b.order);
    if (people.length > MAX_PEOPLE_PER_RETRY) {
      logger.warn(`AI app authorizations waiting to end: ${people.length} people`);
    }
    for (const { userId } of people.slice(0, MAX_PEOPLE_PER_RETRY)) {
      if (stopped()) {
        return;
      }
      // One at a time on purpose: it is a background job, and each is a call to WorkOS.
      await endRevokedAiAppAuthorizations(deps, userId);
    }
  } catch (error: unknown) {
    logger.warn(`AI app authorizations not read: ${safeErrorSummary(error)}`);
  }
}

async function endOne(
  deps: Deps,
  userId: string,
  clientId: string,
  ids: Array<string>,
): Promise<void> {
  try {
    await deps.identity.endAppAuthorizations(userId, clientId);
    await deps.connections.update(
      { userId, id: In(ids) },
      // Not an edit: the version an If-Match is checked against stays as it was.
      { authorizationEndedAt: new Date(), updatedAt: () => "updated_at" },
    );
  } catch (error: unknown) {
    logger.warn(`AI app authorization not ended: ${safeErrorSummary(error)}`);
  }
}
