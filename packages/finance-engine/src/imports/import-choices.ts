import type { TickState } from "./review-groups.js";
import type {
  AccountMap,
  ExistingAccount,
  ImportPreview,
  PreviewAccount,
  PreviewRow,
} from "./review.js";
import { keepOverwriteTicks, overwriteKeys } from "./review.js";

/** What the person has chosen on an accounts and balances import, shared by web and the phone. */
export interface ImportChoices {
  /** Keys of the flagged rows ticked to replace a saved value. */
  replace: ReadonlySet<string>;
  /** Keys of the rows unticked, so they are not saved. */
  leftRows: ReadonlySet<string>;
  /** Refs of the accounts unticked whole. A new one is then not created. */
  leftAccounts: ReadonlySet<string>;
  /** The names typed for new accounts, by ref. */
  names: Readonly<Record<string, string>>;
}

/** Everything in the import is saved, except a row that would replace a value the person has. */
export const INITIAL_CHOICES: ImportChoices = {
  replace: new Set(),
  leftRows: new Set(),
  leftAccounts: new Set(),
  names: {},
};

export const isRowSaved = (row: PreviewRow, choices: ImportChoices): boolean =>
  row.status !== "unchanged" &&
  !choices.leftAccounts.has(row.ref) &&
  !choices.leftRows.has(row.key) &&
  (!row.needsTick || choices.replace.has(row.key));

/** The name typed for a new account, or "" with none. */
export const typedName = (choices: ImportChoices, ref: string): string =>
  Object.hasOwn(choices.names, ref) ? (choices.names[ref] ?? "").trim() : "";

const keysOf = (rows: ReadonlyArray<PreviewRow>, isWanted: (row: PreviewRow) => boolean) =>
  rows.flatMap((row) => (isWanted(row) ? [row.key] : []));

const without = (set: ReadonlySet<string>, keys: ReadonlyArray<string>) => {
  const next = new Set(set);
  for (const key of keys) {
    next.delete(key);
  }
  return next;
};

/** Ticks or unticks a whole account. A row that would replace a saved value keeps its own tick. */
export function toggleAccount(
  rows: ReadonlyArray<PreviewRow>,
  choices: ImportChoices,
  ref: string,
  checked: boolean,
): ImportChoices {
  const keys = keysOf(rows, (r) => r.ref === ref);
  return checked
    ? {
        ...choices,
        leftAccounts: without(choices.leftAccounts, [ref]),
        leftRows: without(choices.leftRows, keys),
      }
    : {
        ...choices,
        replace: without(choices.replace, keys),
        leftAccounts: new Set([...choices.leftAccounts, ref]),
        leftRows: new Set([...choices.leftRows, ...keys]),
      };
}

/**
 * Ticks or unticks rows. An account left with nothing to save is left out whole, unless all it has
 * are flagged rows: those start unticked, so unticking them again leaves out nothing more.
 */
export function toggleRows(
  rows: ReadonlyArray<PreviewRow>,
  choices: ImportChoices,
  keys: ReadonlyArray<string>,
  checked: boolean,
): ImportChoices {
  const wanted = new Set(keys);
  const changed = rows.filter((r) => wanted.has(r.key));
  const refs = [...new Set(changed.map((r) => r.ref))];
  const flagged = keysOf(changed, (r) => r.needsTick);
  if (checked) {
    return {
      ...choices,
      replace: new Set([...choices.replace, ...flagged]),
      leftRows: without(choices.leftRows, keys),
      leftAccounts: without(choices.leftAccounts, refs),
    };
  }
  const plain = keysOf(changed, (r) => !r.needsTick);
  const next: ImportChoices = {
    ...choices,
    replace: without(choices.replace, flagged),
    leftRows: new Set([...choices.leftRows, ...plain]),
  };
  const empty = refs.filter(
    (ref) =>
      rows.some((r) => r.ref === ref && !r.needsTick) &&
      !rows.some((r) => r.ref === ref && (r.status === "unchanged" || isRowSaved(r, next))),
  );
  let left = next;
  for (const ref of empty) {
    left = toggleAccount(rows, left, ref, false);
  }
  return left;
}

/** An account's tick, or `nothing` when a match brings no row that a whole tick could save. */
export function accountTickState(
  rows: ReadonlyArray<PreviewRow>,
  account: PreviewAccount,
  isNew: boolean,
  choices: ImportChoices,
): TickState {
  const own = rows.filter((r) => r.ref === account.ref && r.status !== "unchanged");
  const usual = own.filter((r) => !r.needsTick);
  if (usual.length === 0 && !isNew) {
    return "nothing";
  }
  if (choices.leftAccounts.has(account.ref)) {
    return "none";
  }
  if (usual.every((r) => isRowSaved(r, choices))) {
    return "all";
  }
  return own.some((r) => isRowSaved(r, choices)) ? "some" : "none";
}

export interface ImportPlan {
  /** Accounts that will be created. */
  accounts: number;
  new: number;
  overwrite: number;
  unchanged: number;
  skipped: number;
}

/** What saving will do with these choices. Mirrors the server's counts. */
export function importPlan(
  preview: Pick<ImportPreview, "accounts" | "rows">,
  map: AccountMap,
  choices: ImportChoices,
): ImportPlan {
  const plan: ImportPlan = {
    accounts: preview.accounts.filter((a) => !map[a.ref] && !choices.leftAccounts.has(a.ref))
      .length,
    new: 0,
    overwrite: 0,
    unchanged: 0,
    skipped: 0,
  };
  for (const r of preview.rows) {
    const isLeft = choices.leftAccounts.has(r.ref) || choices.leftRows.has(r.key);
    if (r.status === "unchanged" && !isLeft) {
      plan.unchanged++;
    } else if (r.status !== "unchanged" && isRowSaved(r, choices)) {
      plan[r.status]++;
    } else {
      plan.skipped++;
    }
  }
  return plan;
}

/** Whether a balance the person ticked to replace has changed since, so its tick is dropped. */
export const losesReplaceTick = (
  before: ReadonlyArray<PreviewRow>,
  after: ReadonlyArray<PreviewRow>,
  choices: ImportChoices,
): boolean =>
  keepOverwriteTicks(before, after, choices.replace).size <
  overwriteKeys(before, choices.replace).length;

/** The person's choices once more of the import has arrived. */
export function choicesAfterArrival(
  before: ReadonlyArray<PreviewRow>,
  after: ReadonlyArray<PreviewRow>,
  choices: ImportChoices,
): ImportChoices {
  const arrived = keysOf(after, (r) => choices.leftAccounts.has(r.ref));
  return {
    ...choices,
    replace: keepOverwriteTicks(before, after, choices.replace),
    leftRows: new Set([...choices.leftRows, ...arrived]),
  };
}

export interface ImportCommit {
  accountMap: AccountMap;
  overwriteManual: Array<string>;
  leaveOutAccounts?: Array<string>;
  leaveOutRows?: Array<string>;
  accountNames?: Record<string, string>;
}

/** The commit body for these choices. An older backend refuses a field it does not know, so an unused one is not sent. */
export function importCommit(
  preview: Pick<ImportPreview, "accounts" | "rows">,
  map: AccountMap,
  choices: ImportChoices,
): ImportCommit {
  const leaveOutAccounts = preview.accounts
    .map((a) => a.ref)
    .filter((ref) => choices.leftAccounts.has(ref));
  const leaveOutRows = keysOf(
    preview.rows,
    (r) => choices.leftRows.has(r.key) && !choices.leftAccounts.has(r.ref),
  );
  const renamed = preview.accounts.flatMap((a) => {
    const name = typedName(choices, a.ref);
    const isKept = map[a.ref] || choices.leftAccounts.has(a.ref) || name === "" || name === a.name;
    return isKept ? [] : [[a.ref, name] as const];
  });
  return {
    accountMap: map,
    overwriteManual: overwriteKeys(preview.rows, choices.replace),
    ...(leaveOutAccounts.length > 0 && { leaveOutAccounts }),
    ...(leaveOutRows.length > 0 && { leaveOutRows }),
    ...(renamed.length > 0 && { accountNames: Object.fromEntries(renamed) }),
  };
}

export function propertyNameOf(
  account: PreviewAccount,
  accounts: ReadonlyArray<PreviewAccount>,
  {
    map,
    choices,
    existing,
  }: { map: AccountMap; choices: ImportChoices; existing: ReadonlyArray<ExistingAccount> },
): string | undefined {
  const property = accounts.find((a) => a.ref === account.details?.propertyRef);
  if (!property || choices.leftAccounts.has(property.ref)) {
    return undefined;
  }
  const matchedId = map[property.ref];
  if (matchedId) {
    const saved = existing.find((e) => e.id === matchedId);
    return saved?.type === "Property" ? saved.name : undefined;
  }
  return typedName(choices, property.ref) || property.name;
}
