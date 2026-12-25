import { SnapshotCheckin } from "../../entities/snapshot-checkin.entity";
import { GIVEN_ONCE, OWNER, table } from "../../user-data/user-data";

export const SNAPSHOT_CHECKINS = table({
  entity: SnapshotCheckin,
  key: "snapshotCheckins",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["month", "completedAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["month"],
    batchSize: 500,
    holds: "data",
  },
  reset: { kind: "financial-clear", reason: "check-ins confirm balances that reset removes" },
  // A row is a started check-in; completedAt (null until then) says it was finished (CH-3).
  valueMap: {
    facts: { month: "check-in-done", completedAt: "check-in-done" },
    notFacts: { userId: OWNER },
  },
});
