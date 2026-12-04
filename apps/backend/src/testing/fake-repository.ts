import { FindOperator } from "typeorm";
import type { FindOneOptions, FindOptionsWhere, ObjectLiteral } from "typeorm";
import { vi } from "vite-plus/test";

/**
 * Helpers for typed repository doubles. A service names the repository members it calls in an
 * exported alias (for example `Pick<Repository<BetaMember>, "exists">`); a spec builds a value of
 * that alias from these, so a double that drifts from TypeORM's signatures fails to compile.
 */

/** The `where` of a find option. The services read with one condition object, never a list. */
export function singleWhere<E extends ObjectLiteral>(options?: {
  where?: FindOptionsWhere<E> | Array<FindOptionsWhere<E>>;
}): FindOptionsWhere<E> {
  const where = options?.where;
  if (Array.isArray(where)) {
    // Read as {} a list would match every row; fail loudly so the double gets extended instead.
    throw new Error("singleWhere: a list of where conditions is not supported by this double");
  }
  return where ?? {};
}

/**
 * Whether a cell meets one condition: absent (any value), an In() list (TypeORM keeps the list in
 * the operator's `value`) or an exact value. Other operators never match, so a test using one
 * fails loudly instead of passing by accident.
 */
export function meets<T>(condition: T | FindOperator<T> | undefined, cell: T): boolean {
  if (condition instanceof FindOperator) {
    const list: unknown = condition.value;
    return condition.type === "in" && Array.isArray(list) && list.includes(cell);
  }
  return condition === undefined || condition === cell;
}

/** Whether a row meets every condition of a `where`. */
function matchesWhere<E extends ObjectLiteral>(row: E, where: FindOptionsWhere<E>): boolean {
  const cells = new Map<string, unknown>(Object.entries(row));
  return Object.entries(where).every(([key, condition]: [string, unknown]) =>
    meets(condition, cells.get(key)),
  );
}

/**
 * An in-memory repository over whole entity rows, for a service that reads by `where`. Unlike a
 * canned mock it really evaluates the conditions, so a read that forgets to scope by `userId`
 * finds another user's row and fails the test. Reads return copies, as a database would.
 */
export function fakeRepository<E extends ObjectLiteral>(rows: Array<E> = []) {
  return {
    rows,
    findOne: vi.fn(async (options: FindOneOptions<E>): Promise<E | null> => {
      const found = rows.find((row) => matchesWhere(row, singleWhere(options)));
      return found ? { ...found } : null;
    }),
  };
}

/**
 * A member a test does not reach. It satisfies any method type because it never returns; if the
 * service does call it, the test fails naming the member.
 */
export const notReached = (member: string) => (): never => {
  throw new Error(`The test double's ${member} was called, but this test does not set it up`);
};
