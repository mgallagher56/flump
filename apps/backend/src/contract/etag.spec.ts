import { PreconditionFailedException } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import { claimVersion, expectedVersion, expectedVersions, setEtag, withVersionClaim } from "./etag";

const iso = (dates?: Array<Date>) => dates?.map((d) => d.toISOString());

describe("expectedVersions (BE-16: the If-Match list of PUT /snapshots/:month)", () => {
  it("is undefined without a header, so the write stays unconditional", () => {
    expect(expectedVersions(undefined)).toBeUndefined();
    expect(expectedVersions("  ")).toBeUndefined();
  });

  it("expects no row at all for If-None-Match: *, unless a list says what was read", () => {
    const a = '"2026-11-14T09:30:00.123Z"';
    expect(expectedVersions(undefined, "*")).toEqual([]);
    expect(iso(expectedVersions(a, "*"))).toEqual(["2026-11-14T09:30:00.123Z"]);
    expect(expectedVersions(undefined, a)).toBeUndefined();
  });

  it("reads one ETag or a comma-separated list, also when the header arrives split", () => {
    const a = '"2026-11-14T09:30:00.123Z"';
    const b = '"2026-11-15T10:00:00.000Z"';
    expect(iso(expectedVersions(a))).toEqual(["2026-11-14T09:30:00.123Z"]);
    expect(iso(expectedVersions(`${a}, ${b}`))).toEqual([
      "2026-11-14T09:30:00.123Z",
      "2026-11-15T10:00:00.000Z",
    ]);
    expect(iso(expectedVersions([a, b]))).toHaveLength(2);
  });

  it("is a 412 for anything that is not a list of this API's ETags", () => {
    for (const junk of [
      "*",
      "abc",
      '"2026-11-14T09:30:00.123Z", *',
      '"2026-11-14T09:30:00.123Z",',
    ]) {
      expect(() => expectedVersions(junk)).toThrow(/changed somewhere else/);
    }
  });
});

describe("expectedVersion", () => {
  it("is undefined without an If-Match header", () => {
    expect(expectedVersion(undefined)).toBeUndefined();
    expect(expectedVersion("  ")).toBeUndefined();
  });

  it("reads this API's ETag, strong or weak", () => {
    expect(expectedVersion('"2026-11-14T09:30:00.123Z"')?.toISOString()).toBe(
      "2026-11-14T09:30:00.123Z",
    );
    expect(expectedVersion('W/"2026-11-14T09:30:00.123Z"')?.toISOString()).toBe(
      "2026-11-14T09:30:00.123Z",
    );
  });

  it("answers 412 for a value that can never match", () => {
    for (const value of ["*", "abc", "2026-11-14T09:30:00.123Z", '"a", "b"']) {
      expect(() => expectedVersion(value)).toThrow(PreconditionFailedException);
    }
  });
});

describe("setEtag", () => {
  it("quotes the ISO timestamp and ignores a missing response or date", () => {
    const res = { setHeader: vi.fn() };
    setEtag(res, new Date("2026-11-14T09:30:00.123Z"));
    expect(res.setHeader).toHaveBeenCalledWith("ETag", '"2026-11-14T09:30:00.123Z"');
    res.setHeader.mockClear();
    setEtag(res, undefined);
    setEtag(res, "not a date");
    setEtag(undefined, new Date());
    expect(res.setHeader).not.toHaveBeenCalled();
  });
});

/** A repository whose version update touches `affected` rows and whose owner lookup finds `count`. */
const claimRepository = (affected: number, count: number) => {
  const builder: Record<string, unknown> = {};
  for (const step of ["update", "set", "where"]) {
    builder[step] = () => builder;
  }
  builder.execute = async () => ({ affected });
  builder.getCount = async () => count;
  const scoped = { createQueryBuilder: () => builder };
  const repository = {
    target: "Account",
    manager: {
      transaction: async (fn: (em: unknown) => Promise<unknown>) =>
        fn({ getRepository: () => scoped }),
    },
  };
  return { repository: repository as never, scoped };
};

describe("withVersionClaim", () => {
  it("runs the work on the plain repository when no version is expected", async () => {
    const repository = { manager: { transaction: vi.fn() } };
    const result = await withVersionClaim(
      repository as never,
      { id: "x", user_id: "u" },
      undefined,
      () => new Error("missing"),
      async (repo) => (repo === (repository as never) ? "plain" : "other"),
    );
    expect(result).toBe("plain");
    expect(repository.manager.transaction).not.toHaveBeenCalled();
  });

  const expected = new Date("2026-11-14T09:30:00.123Z");
  const where = { id: "x", user_id: "u" };

  it("runs the work on the transaction's repository when the version matches", async () => {
    const { repository, scoped } = claimRepository(1, 1);
    const work = vi.fn(async (repo: unknown) => (repo === scoped ? "scoped" : "other"));
    await expect(
      withVersionClaim(repository, where, expected, () => new Error("missing"), work),
    ).resolves.toBe("scoped");
  });

  it("is a 412 and skips the work when the row changed since it was read", async () => {
    // No row updated, but the row exists: someone else changed it.
    const { repository } = claimRepository(0, 1);
    const work = vi.fn(async () => "written");
    await expect(
      withVersionClaim(repository, where, expected, () => new Error("missing"), work),
    ).rejects.toThrow(PreconditionFailedException);
    expect(work).not.toHaveBeenCalled();
  });

  it("is the caller's not-found error and skips the work when no row matches", async () => {
    // No row updated and none found for this owner.
    const { repository } = claimRepository(0, 0);
    const work = vi.fn(async () => "written");
    await expect(
      withVersionClaim(repository, where, expected, () => new Error("missing"), work),
    ).rejects.toThrow("missing");
    expect(work).not.toHaveBeenCalled();
  });
});

/** A repository whose metadata maps `userId` to `user_id`, recording each SQL condition. */
const recordingRepository = (affected: number) => {
  const conditions: Array<string> = [];
  const builder: Record<string, unknown> = {};
  for (const step of ["update", "set"]) {
    builder[step] = () => builder;
  }
  builder.where = (sql: string) => {
    conditions.push(sql);
    return builder;
  };
  builder.execute = async () => ({ affected });
  builder.getCount = async () => 1;
  const columns: Record<string, string> = { id: "id", userId: "user_id" };
  const repository = {
    createQueryBuilder: () => builder,
    metadata: {
      findColumnWithPropertyName: (name: string) =>
        name in columns ? { databaseName: columns[name] } : undefined,
    },
  };
  return { repository: repository as never, conditions };
};

describe("claimVersion", () => {
  const expected = new Date("2026-11-14T09:30:00.123Z");

  it("names the column, not the entity property, when given a property name", async () => {
    const { repository, conditions } = recordingRepository(1);
    await expect(claimVersion(repository, { id: "x", userId: "u" }, expected)).resolves.toBe(
      "updated",
    );
    expect(conditions[0]).toContain(`"user_id" = :userId`);
    expect(conditions[0]).not.toContain(`"userId"`);
  });

  it("keeps a column name that is not a property as it is", async () => {
    const { repository, conditions } = recordingRepository(0);
    await expect(claimVersion(repository, { id: "x", user_id: "u" }, expected)).resolves.toBe(
      "stale",
    );
    // The update and the follow-up owner count both name the column.
    expect(conditions[0]).toContain(`"id" = :id AND "user_id" = :user_id`);
    expect(conditions[1]).toBe(`"t"."id" = :id AND "t"."user_id" = :user_id`);
  });
});
