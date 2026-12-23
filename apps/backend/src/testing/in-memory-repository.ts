import { FindOperator } from "typeorm";
import { vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";

type Row = Record<string, unknown>;

const matchesValue = (actual: unknown, expected: unknown): boolean => {
  if (expected instanceof FindOperator && expected.type === "in") {
    return (expected.value as Array<unknown>).includes(actual);
  }
  // A row saved without the column reads as null, as in the database.
  if (expected instanceof FindOperator && expected.type === "isNull") {
    return actual === null || actual === undefined;
  }
  return actual === expected;
};

const matches = (row: Row, where: Row | undefined) =>
  !where || Object.entries(where).every(([key, value]) => matchesValue(row[key], value));

/** The fake list query builder's surface: the chain calls the list handlers make. */
export interface FakeListQueryBuilder {
  where: (condition: string, p?: Row) => FakeListQueryBuilder;
  andWhere: (condition: string, p?: Row) => FakeListQueryBuilder;
  innerJoin: () => FakeListQueryBuilder;
  addSelect: () => FakeListQueryBuilder;
  orderBy: () => FakeListQueryBuilder;
  addOrderBy: () => FakeListQueryBuilder;
  limit: (n: number) => FakeListQueryBuilder;
  offset: (n: number) => FakeListQueryBuilder;
  getRawAndEntities: () => Promise<{ entities: Array<Row>; raw: Array<Row> }>;
}

/** The in-memory repository's surface: its rows and the TypeORM methods it stands in for. */
export interface InMemoryRepository {
  rows: Array<Row>;
  find: Mock<(options?: { where?: Row }) => Promise<Array<Row>>>;
  findOne: Mock<(options?: { where?: Row }) => Promise<Row | null>>;
  create: Mock<(data: Row | Array<Row>) => Row | Array<Row>>;
  save: Mock<(data: Row | Array<Row>) => Promise<Row | Array<Row>>>;
  upsert: Mock<(data: Row, conflictColumns: Array<string>) => Promise<void>>;
  update: Mock<(where: Row, patch: Row) => Promise<void>>;
  remove: Mock<(data: Row) => Promise<Row>>;
  createQueryBuilder: Mock<() => FakeListQueryBuilder>;
  delete: Mock<(where: Row) => Promise<void>>;
}

/**
 * A list query builder for keyset pages (contract/pagination.ts) over `source()`. Conditions of
 * the form `alias.prop = :param` really filter, so an unscoped list still leaks and fails a test;
 * the order, the cursor predicate and the key selects are ignored (the real-Postgres suites cover
 * those).
 */
export const fakeListQueryBuilder = (source: () => Array<Row>): FakeListQueryBuilder => {
  const filters: Array<[string, string]> = [];
  let params: Row = {};
  let take = Number.POSITIVE_INFINITY;
  let skip = 0;
  const qb: FakeListQueryBuilder = {
    where: (condition: string, p?: Row) => qb.andWhere(condition, p),
    andWhere: (condition: string, p?: Row) => {
      params = { ...params, ...p };
      const m = /^\s*"?\w+"?\."?(\w+)"?\s*=\s*:(\w+)\s*$/.exec(condition);
      if (m) {
        filters.push([m[1] as string, m[2] as string]);
      }
      return qb;
    },
    innerJoin: () => qb,
    addSelect: () => qb,
    orderBy: () => qb,
    addOrderBy: () => qb,
    limit: (n: number) => {
      take = n;
      return qb;
    },
    offset: (n: number) => {
      skip = n;
      return qb;
    },
    getRawAndEntities: async () => {
      const entities = source()
        .filter((row) => filters.every(([prop, name]) => row[prop] === params[name]))
        .slice(skip, skip + take)
        .map((row) => ({ ...row }));
      return { entities, raw: entities.map(() => ({})) };
    },
  };
  return qb;
};

/**
 * Minimal in-memory stand-in for a TypeORM repository, used by cross-user
 * tests. Unlike a canned mock it really evaluates `where` clauses, so a
 * handler that forgets to scope by `userId` will leak rows and fail the test.
 * Reads return copies (like a DB would) so unsaved mutation never leaks.
 */
export const createInMemoryRepository = (seed: Array<Row> = []): InMemoryRepository => {
  const rows: Array<Row> = seed.map((row) => ({ ...row }));
  let nextId = 1;

  const saveOne = (data: Row): Row => {
    const existing = data.id ? rows.findIndex((row) => row.id === data.id) : -1;
    if (existing >= 0) {
      rows[existing] = { ...rows[existing], ...data };
      return { ...rows[existing] };
    }
    const created = { id: `new-${nextId++}`, ...data };
    rows.push(created);
    return { ...created };
  };

  return {
    rows,
    find: vi.fn(async (options?: { where?: Row }) =>
      rows.filter((row) => matches(row, options?.where)).map((row) => ({ ...row })),
    ),
    findOne: vi.fn(async (options?: { where?: Row }) => {
      const found = rows.find((row) => matches(row, options?.where));
      return found ? { ...found } : null;
    }),
    create: vi.fn((data: Row | Array<Row>) =>
      Array.isArray(data) ? data.map((row) => ({ ...row })) : { ...data },
    ),
    save: vi.fn(async (data: Row | Array<Row>) =>
      Array.isArray(data) ? data.map(saveOne) : saveOne(data),
    ),
    // ON CONFLICT (conflictColumns) DO UPDATE: insert, or overwrite the row with the same key.
    upsert: vi.fn(async (data: Row, conflictColumns: Array<string>) => {
      const existing = rows.find((row) => conflictColumns.every((c) => row[c] === data[c]));
      if (existing) {
        Object.assign(existing, data);
      } else {
        rows.push({ id: nextId++, ...data });
      }
    }),
    update: vi.fn(async (where: Row, patch: Row) => {
      for (const row of rows) {
        if (matches(row, where)) {
          Object.assign(row, patch);
        }
      }
    }),
    remove: vi.fn(async (data: Row) => {
      const index = rows.findIndex((row) => row.id === data.id);
      if (index >= 0) {
        rows.splice(index, 1);
      }
      return data;
    }),
    createQueryBuilder: vi.fn(() => fakeListQueryBuilder(() => rows)),
    delete: vi.fn(async (where: Row) => {
      for (let i = rows.length - 1; i >= 0; i--) {
        const row = rows[i];
        if (row && matches(row, where)) {
          rows.splice(i, 1);
        }
      }
    }),
  };
};
