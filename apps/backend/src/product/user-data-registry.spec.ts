import "reflect-metadata";
import { ACCOUNT_EXPORT_SECTIONS, AccountExportDocument } from "@flump/api-contract";
import { getMetadataArgsStorage } from "typeorm";
import type { FindOperator } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { ENTITIES } from "../config/typeorm.options";
import { AccountDetail } from "../entities/account-detail.entity";
import { Business } from "../entities/business.entity";
import { ImportBatch } from "../entities/import-batch.entity";
import { UserProfile } from "../entities/user-profile.entity";
import { PLATFORM_RETENTION, PLATFORM_USER_DATA } from "../platform.data";
import { columnsOf, withParents } from "../testing/entity-columns";
import { rowsOfUser } from "../user-data/user-data";
import { FLUMP_RETENTION_POLICIES } from "./retention-policies";
import {
  NON_USER_ENTITIES,
  NOT_USER_LINK_COLUMNS,
  USER_DATA_REGISTRY,
  USER_LINKED_TABLES,
} from "./user-data-registry";

/**
 * The user-data coverage test (BE-04 acceptance): shared by account deletion, the data export and
 * the financial reset, which all walk USER_DATA_REGISTRY. A new entity with a user id column, or a
 * new column on a registered entity, fails here until it has explicit handling.
 */
const storage = getMetadataArgsStorage();
const USER_LIKE = /user|owner/i;
const isUserIdColumn = (c: { propertyName: string; options: { name?: string } }) =>
  c.propertyName === "userId" || c.options.name === "user_id";

const notALink = (entity: { name: string }, property: string) =>
  Object.hasOwn(NOT_USER_LINK_COLUMNS, `${entity.name}.${property}`);

const joinColumnsOf = (entity: unknown) =>
  storage.joinColumns.filter((j) => withParents(entity).includes(j.target));

const relationsOf = (entity: unknown) =>
  storage.relations.filter((r) => withParents(entity).includes(r.target));

/** A column whose property or database name mentions a user or owner (owner_id, created_by_user). */
const isUserLikeColumn = (c: { propertyName: string; options: { name?: string } }) =>
  USER_LIKE.test(c.propertyName) || USER_LIKE.test(c.options.name ?? "");

const looksUserLinked = (entity: { name: string }) =>
  columnsOf(entity).some((c) => isUserLikeColumn(c) && !notALink(entity, c.propertyName)) ||
  relationsOf(entity).length > 0 ||
  joinColumnsOf(entity).length > 0;

describe("user-data registry coverage", () => {
  /** Registry tables plus the linked tables, each entity once. */
  const handled: ReadonlyArray<unknown> = [
    ...USER_DATA_REGISTRY.map((t) => t.entity),
    ...USER_LINKED_TABLES.map((t) => t.entity),
  ];

  it("lists every entity in ENTITIES that has a user id column, exactly once", () => {
    const withUserId = ENTITIES.filter((e) => columnsOf(e).some(isUserIdColumn));
    const registered = handled;
    expect(new Set(registered).size).toBe(registered.length);
    const missing = withUserId.filter((e) => !registered.includes(e)).map((e) => e.name);
    expect(missing, "entities with a user id and no delete/export/reset handling").toEqual([]);
    for (const t of USER_DATA_REGISTRY) {
      expect(ENTITIES).toContain(t.entity);
      // Whose a row is: its user id, or the business it belongs to, never both.
      expect(columnsOf(t.entity).some(isUserIdColumn), t.entity.name).toBe(!t.businessColumn);
      if (t.businessColumn) {
        expect(columnsOf(t.entity).map((c) => c.propertyName)).toContain(t.businessColumn);
      }
    }
    for (const t of USER_LINKED_TABLES) {
      expect(ENTITIES).toContain(t.entity);
    }
  });

  it("holds everything the shared server keeps, and cleans it up", () => {
    expect(USER_DATA_REGISTRY).toEqual(expect.arrayContaining([...PLATFORM_USER_DATA]));
    expect(FLUMP_RETENTION_POLICIES).toEqual(expect.arrayContaining([...PLATFORM_RETENTION]));
  });

  it("an entity with any user-like column or relation is in the registry or the explicit allow-list", () => {
    const unhandled = ENTITIES.filter(
      (e) =>
        looksUserLinked(e) && !handled.includes(e) && !Object.hasOwn(NON_USER_ENTITIES, e.name),
    ).map((e) => e.name);
    expect(unhandled, "user-linked entities with no delete/export/reset handling").toEqual([]);
  });

  it("registered entities link to the user through user_id only (no second user-like column)", () => {
    for (const t of USER_DATA_REGISTRY) {
      const extra = columnsOf(t.entity)
        .filter(
          (c) =>
            isUserLikeColumn(c) &&
            !isUserIdColumn(c) &&
            !Object.hasOwn(NOT_USER_LINK_COLUMNS, `${t.entity.name}.${c.propertyName}`),
        )
        .map((c) => c.propertyName);
      expect(extra, `${t.entity.name}: handle the extra user link explicitly`).toEqual([]);
      expect(relationsOf(t.entity), t.entity.name).toEqual([]);
    }
  });

  it("everything outside the registry is in the allow-list, with a reason", () => {
    const outside = ENTITIES.filter((e) => !handled.includes(e));
    expect(outside.map((e) => e.name).sort()).toEqual(Object.keys(NON_USER_ENTITIES).sort());
    for (const reason of Object.values(NON_USER_ENTITIES)) {
      expect(reason.length).toBeGreaterThan(20);
    }
  });

  it.each(USER_DATA_REGISTRY.map((t) => [t.entity.name, t] as const))(
    "%s: every column is exported or excluded with a reason, never both",
    (_name, t) => {
      const all = columnsOf(t.entity)
        .map((c) => c.propertyName)
        .sort();
      const derived = t.export.derived ?? {};
      const derivedNames = Object.keys(derived);
      const exported = t.export.columns.filter((c) => !derivedNames.includes(c));
      const excluded = Object.keys(t.export.excluded);
      expect([...exported, ...excluded].sort()).toEqual(all);
      expect(exported.filter((c) => excluded.includes(c))).toEqual([]);
      for (const reason of Object.values(t.export.excluded)) {
        expect(String(reason).length).toBeGreaterThan(10);
      }
      for (const c of t.export.orderBy) {
        expect(exported).toContain(c);
      }
      expect(t.export.batchSize).toBeGreaterThan(0);
      // A derived field has no column of its own, is exported, and is computed from a real column.
      for (const [name, rule] of Object.entries(derived)) {
        expect(all, `${name} is a stored column, so it cannot be derived`).not.toContain(name);
        expect(t.export.columns).toContain(name);
        expect(all).toContain(rule.from);
        expect(
          excluded,
          `${name} must not be computed from a column kept out of the export`,
        ).not.toContain(rule.from);
        expect(rule.reason.length).toBeGreaterThan(20);
      }
    },
  );

  it("bankConnections exports institutionName derived from the stored institutionId (E36 D2)", () => {
    const t = USER_DATA_REGISTRY.find((x) => x.key === "bankConnections");
    const rule = t?.export.derived?.institutionName;
    expect(rule?.from).toBe("institutionId");
    expect(rule?.compute("monzo")).toBe("Monzo Bank");
    expect(rule?.compute("STARLING")).toBe("Starling Bank");
    expect(rule?.compute("acme")).toBe("acme");
  });

  it.each(USER_DATA_REGISTRY.map((t) => [t.key, t] as const))(
    "%s: the projection matches the export document schema field for field",
    (key, t) => {
      const schema = ACCOUNT_EXPORT_SECTIONS[key];
      expect(Object.keys(schema.shape)).toEqual([...t.export.columns]);
      const docField = AccountExportDocument.shape[key];
      expect(docField, key).toBeDefined();
    },
  );

  it("every export section has exactly one registry table", () => {
    expect(USER_DATA_REGISTRY.map((t) => t.key).sort()).toEqual(
      Object.keys(ACCOUNT_EXPORT_SECTIONS).sort(),
    );
  });

  it("never exports a secret column", () => {
    const exported = USER_DATA_REGISTRY.flatMap((t) => t.export.columns.map(String));
    for (const secret of ["tokenHash", "accessToken", "refreshToken"]) {
      expect(exported).not.toContain(secret);
    }
  });

  it.each(USER_DATA_REGISTRY.map((t) => [t.entity.name, t] as const))(
    "%s: every column is tied to a value-map fact or marked as no fact, exactly once",
    (_name, t) => {
      // The same rule scripts/check-value-map.ts applies from the source text, here against
      // TypeORM's real metadata, so a gap in the check's parser cannot hide a column. That script
      // also checks each fact id against docs/system/value-map.yaml.
      const tie = t.valueMap;
      const all = columnsOf(t.entity)
        .map((c) => c.propertyName)
        .sort();
      if ("noUserFacts" in tie) {
        expect(tie.noUserFacts.length, t.entity.name).toBeGreaterThan(20);
        // Listed, so a new column on the table still has to be placed.
        expect([...tie.columns].sort()).toEqual(all);
        return;
      }
      const facts = Object.keys(tie.facts);
      const notFacts = Object.keys(tie.notFacts);
      expect([...facts, ...notFacts].sort()).toEqual(all);
      expect(facts.filter((c) => notFacts.includes(c))).toEqual([]);
      for (const id of Object.values(tie.facts)) {
        expect(String(id)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      }
      for (const reason of Object.values(tie.notFacts)) {
        expect(String(reason).length).toBeGreaterThan(10);
      }
    },
  );

  it("every table has a reset decision with a reason", () => {
    for (const t of USER_DATA_REGISTRY) {
      expect(["financial-clear", "revoke", "keep"]).toContain(t.reset.kind);
      expect(t.reset.reason.length, t.key).toBeGreaterThan(10);
      expect(t.deleteOnErasure).toBe(true);
    }
  });

  describe("linked tables", () => {
    it.each(USER_LINKED_TABLES.map((t) => [t.entity.name, t] as const))(
      "%s: links to the user through its declared user columns, with no relation",
      (_name, t) => {
        const userLike = columnsOf(t.entity)
          .filter((c) => isUserLikeColumn(c) && !notALink(t.entity, c.propertyName))
          .map((c) => c.propertyName);
        const second = t.secondUserColumn ? [t.secondUserColumn] : [];
        expect(userLike, t.entity.name).toEqual([t.userColumn, ...second]);
        if (t.secondUserColumn) {
          // Erasing either person deletes the row (or takes the second out of the first's own
          // record, below), and neither is told who the other is.
          expect(t.erasure).toBe("delete-rows");
          expect(Object.keys(t.export.excluded)).toContain(t.secondUserColumn);
        }
        // Kept for the first person only by saying which function takes the second one out of it.
        if (t.keptWithoutSecond !== undefined) {
          expect(t.secondUserColumn).toBeDefined();
          expect(t.keptWithoutSecond).toMatch(/^\w+, before the sweep, .{40,}/);
        }
        expect(relationsOf(t.entity), t.entity.name).toEqual([]);
        // A user_id column is only ever deleted with the user, never blanked.
        if (t.userColumn === "userId") {
          expect(t.erasure).toBe("delete-rows");
        }
      },
    );

    it.each(USER_LINKED_TABLES.map((t) => [t.entity.name, t] as const))(
      "%s: every column is described in the export or excluded with a reason, never both",
      (_name, t) => {
        const all = columnsOf(t.entity)
          .map((c) => c.propertyName)
          .sort();
        const exported = [...t.export.columns];
        const excluded = Object.keys(t.export.excluded);
        expect([...exported, ...excluded].sort()).toEqual(all);
        expect(exported.filter((c) => excluded.includes(c))).toEqual([]);
        expect(exported).not.toContain(t.userColumn);
        expect(exported).not.toContain("tokenHash");
        for (const reason of Object.values(t.export.excluded)) {
          expect(String(reason).length).toBeGreaterThan(10);
        }
        expect(t.export.via.length).toBeGreaterThan(20);
        expect(t.reset.reason.length).toBeGreaterThan(10);
      },
    );

    it.each(USER_LINKED_TABLES.map((t) => [t.entity.name, t] as const))(
      "%s: every column is tied to a value-map fact or marked as no fact, exactly once",
      (_name, t) => {
        const tie = t.valueMap;
        const all = columnsOf(t.entity)
          .map((c) => c.propertyName)
          .sort();
        if ("noUserFacts" in tie) {
          expect(tie.noUserFacts.length).toBeGreaterThan(20);
          expect([...tie.columns].sort()).toEqual(all);
          return;
        }
        expect([...Object.keys(tie.facts), ...Object.keys(tie.notFacts)].sort()).toEqual(all);
      },
    );
  });

  it("picks a business's rows by the business's owner, and every other row by its user", () => {
    expect(rowsOfUser({}, "user-1")).toEqual({ userId: "user-1" });
    const { businessId }: { businessId?: FindOperator<string> } = rowsOfUser(
      { businessColumn: "businessId" },
      "user-1",
    );
    expect(businessId?.getSql?.("c")).toBe(
      'c IN (SELECT "id" FROM "businesses" WHERE "user_id" = :businessOwner)',
    );
    expect(businessId?.objectLiteralParameters).toEqual({ businessOwner: "user-1" });
  });

  it("deletes children before parents and the profile last", () => {
    const order = USER_DATA_REGISTRY.map((t) => t.entity);
    // account_details.import_batch_id references import_batches.
    expect(order.indexOf(AccountDetail)).toBeLessThan(order.indexOf(ImportBatch));
    // Whose a business's rows are is read from the business, so it goes after them.
    for (const t of USER_DATA_REGISTRY.filter((x) => x.businessColumn)) {
      expect(order.indexOf(t.entity), t.key).toBeLessThan(order.indexOf(Business));
    }
    expect(order.at(-1)).toBe(UserProfile);
  });
});
