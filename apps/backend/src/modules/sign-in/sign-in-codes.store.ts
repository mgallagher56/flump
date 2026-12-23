import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

/** What is kept of one emailed code: never the code itself, and not whose it is. */
export interface SignInCodeRecord {
  /** Names the ticket it goes with. */
  ticketId: string;
  /** Keyed digest of the code (`codeDigest`). */
  digest: string;
  /** WorkOS Radar's name for the attempt, told back when the code is checked. */
  attempt: string | null;
}

const CodeRow = z.object({ digest: z.string(), attempt: z.string().nullable() });

/** `sign_in_codes`: the codes sent in the last ten minutes. */
@Injectable()
export class SignInCodesStore {
  constructor(private readonly dataSource: DataSource) {}

  async save(record: SignInCodeRecord, expiresAt: Date): Promise<void> {
    await this.dataSource.query(`DELETE FROM "sign_in_codes" WHERE "expires_at" <= now()`);
    await this.dataSource.query(
      `INSERT INTO "sign_in_codes" ("ticket_id", "digest", "attempt", "expires_at")
       VALUES ($1, $2, $3, $4)`,
      [record.ticketId, record.digest, record.attempt, expiresAt],
    );
  }

  /** Takes a code out of use. False when something else already has. */
  async use(ticketId: string): Promise<boolean> {
    const rows = parseRows(
      "sign-in-codes.use",
      z.object({ ticket_id: z.string() }),
      await this.dataSource.query(
        `WITH "used" AS (DELETE FROM "sign_in_codes" WHERE "ticket_id" = $1 RETURNING "ticket_id")
         SELECT "ticket_id" FROM "used"`,
        [ticketId],
      ),
    );
    return rows.length > 0;
  }

  /** Null when no code was sent for the ticket, or it has run out. */
  async find(ticketId: string): Promise<SignInCodeRecord | null> {
    const [row] = parseRows(
      "sign-in-codes.find",
      CodeRow,
      await this.dataSource.query(
        `SELECT "digest", "attempt" FROM "sign_in_codes"
         WHERE "ticket_id" = $1 AND "expires_at" > now()`,
        [ticketId],
      ),
    );
    return row ? { ticketId, ...row } : null;
  }
}
