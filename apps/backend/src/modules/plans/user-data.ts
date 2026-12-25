import { z } from "zod";
import { SavedPlan } from "../../entities/saved-plan.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";
import type { StoredValue } from "../../user-data/user-data";

/** JSON kept as text, as the value it holds. */
function jsonOrStoredText(stored: StoredValue): StoredValue {
  if (typeof stored !== "string") {
    return stored;
  }
  try {
    return z.json().parse(JSON.parse(stored));
  } catch {
    return stored;
  }
}

export const PLANS = table({
  entity: SavedPlan,
  key: "plans",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["id", "name", "changes", "createdAt", "updatedAt"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
    exported: { changes: jsonOrStoredText },
  },
  reset: {
    kind: "financial-clear",
    reason: "a saved plan holds amounts the person typed and names lines of their budget",
  },
  valueMap: {
    facts: { name: "saved-plans", changes: "saved-plans" },
    notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
  },
});
