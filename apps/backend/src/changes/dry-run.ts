import { BadRequestException, NotFoundException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import type { EntityManager } from "typeorm";
import type { FieldsRefusal } from "./change-handler";

/** Thrown inside the savepoint to roll the dry run back; never leaves `dryRunRefusal`. */
class DryRunRolledBack extends Error {}

/** A Postgres integrity constraint violation (SQLSTATE class 23: foreign key, unique, check). */
const isIntegrityViolation = (error: unknown): boolean => {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError: unknown = error.driverError;
  return (
    typeof driverError === "object" &&
    driverError !== null &&
    "code" in driverError &&
    typeof driverError.code === "string" &&
    driverError.code.startsWith("23")
  );
};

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
 * Runs a domain write in a savepoint and always rolls it back, to learn whether the write would
 * go ahead with these fields now. A 400 or 404 from the domain, or a database integrity error, is
 * a refusal of the fields (with the field the 400 names, when the caller sent it); any other error
 * is thrown. `em` must be inside a transaction, so the savepoint never commits anything.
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
    if (error instanceof BadRequestException) {
      const field = refusedField(error, new Set(sentFields));
      return field === undefined ? {} : { field };
    }
    if (error instanceof NotFoundException || isIntegrityViolation(error)) {
      return {};
    }
    throw error;
  }
  return null;
}
