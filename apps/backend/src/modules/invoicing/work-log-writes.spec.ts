import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { createWorkLogsIn } from "./work-log-writes";

const OWNER = ["user", "wl"].join("-");

/** The part of an inserted row the fake reads: its id and description. */
interface SentRow {
  id: string;
  description: string;
}

/**
 * An entity manager whose INSERT ... RETURNING gives the rows back in reverse (SQL does not
 * promise VALUES order), each with a version made from the day in its description ("Work 3" is
 * 3 January 2026), or no rows at all with `dropAll`. Records the rows sent.
 */
function reversingManager(dropAll = false) {
  const inserted: Array<Array<SentRow>> = [];
  const builder = {
    insert: () => builder,
    values: (rows: Array<SentRow>) => {
      inserted.push(rows);
      return builder;
    },
    returning: () => builder,
    execute: async () => {
      const rows = dropAll ? [] : (inserted.at(-1) ?? []);
      return {
        raw: [...rows].reverse().map((row) => ({
          id: row.id.toUpperCase(),
          updated_at: new Date(Date.UTC(2026, 0, Number(row.description.slice(5)))),
        })),
      };
    },
  };
  const getRepository = vi.fn((entity: unknown) => {
    expect(entity).toBe(WorkLogEntry);
    return { createQueryBuilder: () => builder };
  });
  const em: EntityManager = Object.assign(Object.create(null), { getRepository });
  return { em, inserted };
}

const inputs = [1, 2, 3].map((day) => ({
  fields: {
    date: "2026-01-05",
    description: `Work ${day}`,
    hoursWorked: 1,
    hourlyRate: 50,
  },
}));

describe("createWorkLogsIn", () => {
  it("gives each entry its own id and version, in the order given, whatever order RETURNING uses", async () => {
    const { em, inserted } = reversingManager();
    const out = await createWorkLogsIn(em, OWNER, inputs);
    const rows = inserted.flat();
    // The ids are made before the INSERT, one each, and sent with the rows.
    expect(new Set(rows.map((row) => row.id)).size).toBe(3);
    expect(out.map((one) => one.id)).toEqual(rows.map((row) => row.id));
    // "Work 1" was returned last but keeps its own version: 1 January 2026, and so on.
    expect(out.map((one) => one.updatedAt.toISOString())).toEqual([
      "2026-01-01T00:00:00.000Z",
      "2026-01-02T00:00:00.000Z",
      "2026-01-03T00:00:00.000Z",
    ]);
  });

  it("fails when a row of the batch is not returned", async () => {
    const { em } = reversingManager(true);
    await expect(createWorkLogsIn(em, OWNER, inputs.slice(0, 1))).rejects.toThrow(
      "A row of the batch was not inserted",
    );
  });
});
