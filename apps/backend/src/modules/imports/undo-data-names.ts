import { z } from "zod";
import { readName } from "../../security/name-cipher";

/** A JSON value, as the jsonb column holds it. */
const Json = z.json();
type Json = z.infer<typeof Json>;

/** The parts of the undo data read here; every other key passes through as it is. */
const UndoEntryShape = z.looseObject({
  kind: z.string(),
  action: z.string(),
  snapshot: Json,
  targetId: z.string().optional(),
});
type UndoEntryShape = z.infer<typeof UndoEntryShape>;
const UndoDataShape = z.looseObject({ changes: z.array(UndoEntryShape).optional() });

const StoredGoal = z.looseObject({ id: z.string(), label: z.string().nullable() });
type StoredGoal = z.infer<typeof StoredGoal>;

const AccountEditSnapshot = z.looseObject({ storedName: z.string() });

const GoalEditSnapshot = z.looseObject({ storedLabel: z.string().nullable() });

const AccountDeleteSnapshot = z.looseObject({
  account: z.looseObject({ id: z.string(), name: z.string() }),
  goals: z.array(StoredGoal),
});

/**
 * A committed change set's undo data keeps the names an account or goal delete removed, or a rename replaced, as they
 * were stored (ciphertext under the row's id when name encryption is on), so the undo can put
 * them back unchanged. The export shows them as the accounts and goals sections do: read through
 * `readName`, the name subscriber's own rule, so a person's file never carries the ciphertext.
 * Anything else in the undo data is returned as it is.
 */
export function revertDataForExport(stored: Json): Json {
  const parsed = UndoDataShape.safeParse(stored);
  if (!parsed.success || !parsed.data.changes) {
    return stored;
  }
  return Json.parse({ ...parsed.data, changes: parsed.data.changes.map(entryForExport) });
}

const goalForExport = (goal: StoredGoal): StoredGoal => ({
  ...goal,
  label: readName("account_goals", "label", goal.id, goal.label),
});

function snapshotForExport(entry: UndoEntryShape): Json {
  if (entry.kind === "account" && entry.action === "edit" && entry.targetId) {
    const parsed = AccountEditSnapshot.safeParse(entry.snapshot);
    return parsed.success
      ? Json.parse({
          ...parsed.data,
          storedName: readName("accounts", "name", entry.targetId, parsed.data.storedName),
        })
      : entry.snapshot;
  }
  if (entry.kind === "savings_goal" && entry.action === "edit" && entry.targetId) {
    const parsed = GoalEditSnapshot.safeParse(entry.snapshot);
    return parsed.success
      ? Json.parse({
          ...parsed.data,
          storedLabel: readName("account_goals", "label", entry.targetId, parsed.data.storedLabel),
        })
      : entry.snapshot;
  }
  if (entry.action !== "delete") {
    return entry.snapshot;
  }
  if (entry.kind === "account") {
    const parsed = AccountDeleteSnapshot.safeParse(entry.snapshot);
    if (!parsed.success) {
      return entry.snapshot;
    }
    const { account, goals } = parsed.data;
    return Json.parse({
      ...parsed.data,
      account: { ...account, name: readName("accounts", "name", account.id, account.name) },
      goals: goals.map(goalForExport),
    });
  }
  if (entry.kind === "savings_goal") {
    const parsed = StoredGoal.safeParse(entry.snapshot);
    return parsed.success ? Json.parse(goalForExport(parsed.data)) : entry.snapshot;
  }
  return entry.snapshot;
}

function entryForExport(entry: UndoEntryShape): UndoEntryShape {
  return { ...entry, snapshot: snapshotForExport(entry) };
}
