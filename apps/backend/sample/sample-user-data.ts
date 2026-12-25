import { Injectable } from "@nestjs/common";
import { PLATFORM_USER_DATA } from "../src/platform.data";
import { GIVEN_ONCE, OWNER, ROW_ID, table, WRITTEN_AT } from "../src/user-data/user-data";
import type { BeforeErasure, UserData } from "../src/user-data/user-data";
import { Task } from "./tasks";

const TASKS = table({
  entity: Task,
  key: "tasks",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "title", "createdAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["createdAt", "id"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "keep", reason: "the sample has no reset" },
  valueMap: {
    facts: {},
    notFacts: { id: ROW_ID, userId: OWNER, title: "a task as typed", createdAt: WRITTEN_AT },
  },
});

const tables = [TASKS, ...PLATFORM_USER_DATA];

/** What the sample holds on a person: its tasks, and what the shared server keeps. */
export const SAMPLE_USER_DATA: UserData = {
  tables,
  linkedTables: [],
  cascadeOnlyTables: {},
  export: {
    schemaVersion: 1,
    sections: tables.map((t) => t.key),
    notes: () => Promise.resolve(["Everything the sample holds about you."]),
    holdsMore: () => Promise.resolve(false),
  },
  erasure: { beforeTables: [], afterTables: [], removeStrays: () => Promise.resolve({}) },
};

/** The sample gives nothing to an outside service, so an erasure has nobody to tell first. */
@Injectable()
export class NothingBeforeErasure implements BeforeErasure {
  run(): Promise<void> {
    return Promise.resolve();
  }
}
