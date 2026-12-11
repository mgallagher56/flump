import type { StagedChange } from "../entities/import-batch.entity";
import type { ChangeCall, ChangeScope } from "./change-handler";

/** A memo over the rows of a change set, in staged order, with the refs it has read. */
export interface SetMemo<M> {
  refs: Array<string>;
  /** Each read row's place, by ref. */
  index: Map<string, number>;
  memo: M;
}

/** A memo as memoOverSet returns it, with the place of the row being checked. */
export interface SetRead<M> {
  memo: M;
  at: number;
}

/**
 * What a handler's checkSet reads of the change set, built once per staging, review or commit call
 * (keyed on ChangeScope.call) and extended as the set grows, so checking every row reads each row
 * once, not once per row. Staging builds a scope per row (the rows staged so far, then this one),
 * so the memo covers the rows before the one checked and grows by the rows staging accepts; a row
 * staging refused is never read into it. At review and commit the scope is the whole set.
 *
 * Returns the memo, read over every row of the scope except `change` when it is the last row (the
 * row staging is checking), and `at`: the place of `change` in the set, or the number of rows read
 * when it is not among them. `add` reads one row into the memo, at its place.
 */
export function memoOverSet<M>(
  memos: WeakMap<ChangeCall, SetMemo<M>>,
  scope: ChangeScope,
  change: StagedChange,
  init: () => M,
  add: (memo: M, row: StagedChange, at: number) => void,
): SetRead<M> {
  const rows = scope.changes;
  const upto = rows.at(-1)?.ref === change.ref ? rows.length - 1 : rows.length;
  let held = memos.get(scope.call);
  const last = held ? held.refs.length - 1 : -1;
  // The memo is read over a prefix of this scope's rows, or it is read again from the start.
  if (!held || held.refs.length > upto || (last >= 0 && rows[last]?.ref !== held.refs[last])) {
    held = { refs: [], index: new Map(), memo: init() };
    memos.set(scope.call, held);
  }
  for (let at = held.refs.length; at < upto; at++) {
    const row = rows[at];
    if (row) {
      add(held.memo, row, at);
      held.refs.push(row.ref);
      held.index.set(row.ref, at);
    }
  }
  return { memo: held.memo, at: held.index.get(change.ref) ?? held.refs.length };
}
