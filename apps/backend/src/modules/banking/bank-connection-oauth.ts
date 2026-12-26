import {
  createOAuthStateRecord,
  hashOAuthState,
  MAX_OAUTH_STATE_LENGTH,
  verifyOAuthStateRecord,
  withPkceChallenge,
} from "@flump/banking/server";
import type { ConsumedOAuthState, IssuedOAuthState } from "@flump/banking/server";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

export { withPkceChallenge };

// Audit M4: the OAuth state was `institutionId:userId`, guessable, so a forged callback could
// link an attacker's bank to a victim's account. It is now 256 random bits, stored only as a
// hash, single use and valid for ten minutes, and every consent carries a PKCE S256 challenge.
// BE-06: when the callback is built it must write the `bank_connection.connected` audit row and
// the `bank_access` consent in the transaction that stores the tokens (see finance.service.ts).
// No callback route exists yet (bank connections are off, D11); `consumeOAuthState` is what it
// must call before exchanging the code.

/** The columns consumeOAuthState reads back, as pg returns them (bank_oauth_states DDL). */
const ConsumedStateRow = z.object({
  user_id: z.string(),
  institution_id: z.string(),
  code_verifier: z.string(),
  redirect_uri: z.string(),
  expires_at: z.date(),
});

/** Creates and stores a fresh state and PKCE verifier for one consent redirect. */
export async function issueOAuthState(
  manager: EntityManager,
  input: { userId: string; institutionId: string; redirectUri: string; now?: Date },
): Promise<IssuedOAuthState> {
  const now = input.now ?? new Date();
  const { issued, record } = createOAuthStateRecord({ ...input, now });
  // Expired rows are useless; clearing this user's on each issue keeps the table small. A state
  // is refused from its expiry instant on (verifyOAuthStateRecord), so that instant prunes it too.
  await manager.query(
    `DELETE FROM "bank_oauth_states" WHERE "user_id" = $1 AND "expires_at" <= $2`,
    [input.userId, now],
  );
  await manager.query(
    `INSERT INTO "bank_oauth_states"
       ("user_id", "institution_id", "state_hash", "code_verifier", "redirect_uri", "expires_at")
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      record.userId,
      record.institutionId,
      record.stateHash,
      record.encryptedCodeVerifier,
      record.redirectUri,
      record.expiresAt,
    ],
  );
  return issued;
}

/**
 * Spends a state exactly once: the row is deleted in the same statement that reads it, so a
 * replayed or concurrent callback gets null. Null too when expired, tampered, or for another
 * institution. A state issued to anyone but `userId`, the signed-in person, is null and kept.
 */
export async function consumeOAuthState(
  manager: EntityManager,
  input: { userId: string; state: string; institutionId: string; now?: Date },
): Promise<ConsumedOAuthState | null> {
  const { userId, state, institutionId, now = new Date() } = input;
  if (!state || state.length > MAX_OAUTH_STATE_LENGTH) {
    return null;
  }
  const stateHash = hashOAuthState(state);
  const result: unknown = await manager.query(
    `DELETE FROM "bank_oauth_states" WHERE "state_hash" = $1 AND "user_id" = $2
     RETURNING "user_id", "institution_id", "code_verifier", "redirect_uri", "expires_at"`,
    [stateHash, userId],
  );
  // A DELETE RETURNING through query() yields [rows, count] on the pg driver; parseRows reads
  // both shapes. A row that does not parse throws after the delete: the state is spent and the
  // consent fails closed (the person starts it again), as for a tampered state.
  const [row] = parseRows("oauth.consume-state", ConsumedStateRow, result);
  if (!row) {
    return null;
  }
  return verifyOAuthStateRecord(
    {
      userId: row.user_id,
      institutionId: row.institution_id,
      stateHash,
      encryptedCodeVerifier: row.code_verifier,
      redirectUri: row.redirect_uri,
      expiresAt: new Date(row.expires_at),
    },
    { state, institutionId, now },
  );
}
