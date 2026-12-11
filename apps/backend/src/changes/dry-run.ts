import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  PreconditionFailedException,
} from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import type { EntityManager } from "typeorm";
import { changeRefusalOf } from "./change-handler";
import type { FieldsRefusal } from "./change-handler";

/** Thrown inside the savepoint to roll the dry run back; never leaves `dryRunRefusal`. */
class DryRunRolledBack extends Error {}

/** The SQLSTATE of a failed query, when the driver gave one. */
const sqlState = (error: unknown): string | undefined => {
  if (!(error instanceof QueryFailedError)) {
    return undefined;
  }
  const driverError: unknown = error.driverError;
  return typeof driverError === "object" &&
    driverError !== null &&
    "code" in driverError &&
    typeof driverError.code === "string"
    ? driverError.code
    : undefined;
};

/** A Postgres integrity constraint violation (SQLSTATE class 23: foreign key, unique, check). */
export const isIntegrityViolation = (error: unknown): boolean =>
  sqlState(error)?.startsWith("23") ?? false;

/**
 * A Postgres unique violation (SQLSTATE 23505): a row another request saved first took the value
 * (two invoices taking one number), a race rather than a fault of the fields.
 */
export const isUniqueViolation = (error: unknown): boolean => sqlState(error) === "23505";

/** A Postgres data exception (SQLSTATE class 22: a value out of range, a bad date). */
const isDataException = (error: unknown): boolean => sqlState(error)?.startsWith("22") ?? false;

/** The field a domain 400 names (`body.<field>` in its issues), when it is one the caller sent. */
function refusedField(error: BadRequestException, sent: ReadonlySet<string>): string | undefined {
  const response = error.getResponse();
  if (typeof response !== "object" || response === null || !("issues" in response)) {
    return undefined;
  }
  const issues: unknown = response.issues;
  const first: unknown = Array.isArray(issues) ? issues[0] : undefined;
  if (typeof first !== "object" || first === null || !("path" in first)) {
    return undefined;
  }
  const path = typeof first.path === "string" ? first.path.replace(/^body\./, "") : "";
  return sent.has(path) ? path : undefined;
}

/**
 * The row error for a domain refusal of the fields, or null for an error that is not one (a bug or
 * a lost connection, which the caller throws). A 400 names the field it gives when the caller sent
 * it; a 412 means the record moved on (stale_target); a 409 is a rule that holds the record now
 * (locked, or the code withChangeRefusal put on it); a 404, an integrity violation or a data exception refuses the fields as a whole.
 */
export function refusalOf(error: unknown, sentFields: ReadonlyArray<string>): FieldsRefusal | null {
  if (error instanceof BadRequestException) {
    const field = refusedField(error, new Set(sentFields));
    return field === undefined ? {} : { field };
  }
  if (error instanceof PreconditionFailedException) {
    return { code: "stale_target" };
  }
  const marked = changeRefusalOf(error);
  if (marked) {
    return { code: marked };
  }
  if (error instanceof ConflictException) {
    return { code: "locked" };
  }
  if (error instanceof NotFoundException || isIntegrityViolation(error) || isDataException(error)) {
    return {};
  }
  return null;
}

/**
 * Runs pure domain rules (no database) over the fields, as the write would before it saves. A rule
 * that throws a domain refusal is a refusal of the fields; any other error is thrown.
 */
export function checkInMemory(
  sentFields: ReadonlyArray<string>,
  rules: () => void,
): FieldsRefusal | null {
  try {
    rules();
    return null;
  } catch (error) {
    const refusal = refusalOf(error, sentFields);
    if (refusal === null) {
      throw error;
    }
    return refusal;
  }
}

/**
 * Runs a domain write in a savepoint and always rolls it back, to learn whether the write would
 * go ahead with these fields now. A domain refusal (see `refusalOf`) is a refusal of the fields;
 * any other error is thrown. `em` must be inside a transaction, so the savepoint never commits
 * anything. A savepoint and a write per row are costly over 5,000 rows, so a handler calls this
 * only when a rule reads other rows; rules on the fields alone go through `checkInMemory`.
 */
export async function dryRunRefusal(
  em: EntityManager,
  sentFields: ReadonlyArray<string>,
  write: (savepoint: EntityManager) => Promise<object>,
): Promise<FieldsRefusal | null> {
  try {
    await em.transaction(async (savepoint) => {
      await write(savepoint);
      throw new DryRunRolledBack();
    });
  } catch (error) {
    if (error instanceof DryRunRolledBack) {
      return null;
    }
    const refusal = refusalOf(error, sentFields);
    if (refusal === null) {
      throw error;
    }
    return refusal;
  }
  return null;
}
