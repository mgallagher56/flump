/**
 * How the check-in saves (plan 9.6): each answer is one `PUT /snapshots/:month` with the body the
 * engine's `checkInPayload` builds, so it carries `checkIn: true` (the server records the month as
 * started) and `complete: true` once every account has a figure. Saves run one at a time, in order,
 * so each payload knows what was saved before it, as on web. A failure is answered as one: the caller
 * keeps the answer on screen and offers to try again; nothing is retried behind the person's back.
 *
 * Offline (11 December 2026) each save is kept on the phone, shown at once and sent when Flump
 * answers again (`checkInEdit.ts`); the saves of one month fold into one kept change. Online, a save
 * for a month with a kept change still waiting goes in turn behind it, never overtaking it.
 */
import { checkInPayload } from "@flump/finance-engine/check-in";
import type { CheckInStep, CheckInValue, SnapshotPayload } from "@flump/finance-engine/check-in";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { useApi } from "../../data/ApiProvider";
import { isMonthConflict, putSnapshot, readMonthAgain } from "../../data/checkIn";
import type { AccountDetails, Accounts } from "../../data/checkIn";
import {
  changedUnseen,
  checkInEdit,
  checkInTarget,
  landSnapshot,
  monthAsRead,
  monthFigures,
} from "../../data/checkInEdit";
import { cannotReach } from "../../data/outbox";
import type { FieldValue, QueuedEdit } from "../../data/outbox";
import { useOutboxContext } from "../../data/OutboxProvider";
import { queryKeys } from "../../data/queryKeys";

/**
 * How a save ended: sent (Flump has it), kept (kept on the phone and shown, to send when Flump
 * answers: offline, or Flump could not be reached), changed (not saved, as a figure was changed
 * somewhere else, and the month has been read again) or failed (nothing changed).
 */
type CheckInSaveResult = "sent" | "kept" | "changed" | "failed";

export interface CheckInSave {
  result: CheckInSaveResult;
  completes: boolean;
  moved: ReadonlyArray<string>;
}

export interface SaveCheckIn {
  /** Saves some answers. `answered` reads the accounts saved in this check-in when the save runs. */
  save(
    steps: ReadonlyArray<CheckInStep>,
    values: ReadonlyArray<CheckInValue>,
    answered: () => ReadonlySet<string>,
  ): Promise<CheckInSave>;
  /** Marks the month done when every account already had a figure (web's "Finish check-in"). */
  finish(): Promise<CheckInSave>;
}

export interface MonthReadAgain {
  accounts: Accounts;
  details: AccountDetails;
}

export function useSaveCheckIn(
  month: string,
  details: AccountDetails,
  onReadAgain: (latest: MonthReadAgain, moved: ReadonlySet<string>) => void,
): SaveCheckIn {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const own = useRef<Record<string, FieldValue>>({});
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const send = useCallback(
    (payload: () => SnapshotPayload, steps: ReadonlyArray<CheckInStep>) => {
      const run = async (): Promise<CheckInSave> => {
        const body = payload();
        const ids = new Set(body.values.map((value) => value.accountId));
        const cached = () =>
          queryClient.getQueryData<AccountDetails>(queryKeys.accountDetails()) ?? details;
        const shown = monthFigures(details, month);
        const shownNow = (id: string) => own.current[id] ?? shown[id] ?? null;
        const look = () => {
          const read = monthAsRead(cached(), month, ids);
          const edit = checkInEdit(queryClient, month, body, steps, cached());
          return { ...read, edit, unseen: changedUnseen(edit, read.figures, shownNow) };
        };
        const ended = (result: CheckInSaveResult, moved: ReadonlyArray<string> = []) => ({
          result,
          completes: body.complete === true,
          moved,
        });
        const saved = (result: "sent" | "kept", edit: Pick<QueuedEdit, "body">) => {
          for (const id of ids) {
            own.current[id] = edit.body[id] ?? null;
          }
          return ended(result);
        };
        const changed = (latest: MonthReadAgain) => {
          const now = monthFigures(latest.details, month);
          const moved = steps.flatMap(({ accountId }) =>
            (now[accountId] ?? null) === shownNow(accountId) ? [] : [accountId],
          );
          for (const id of moved) {
            delete own.current[id];
          }
          onReadAgain(latest, new Set(moved));
          return ended("changed", moved);
        };
        const keep = async (edit: Omit<QueuedEdit, "queuedAt" | "id">) => {
          try {
            await outbox?.outbox.update(edit);
            return outbox ? saved("kept", edit) : ended("failed");
          } catch {
            return ended("failed");
          }
        };
        const first = look();
        // Offline, or behind a change to this month still waiting: kept, and sent in turn.
        const waits =
          outbox !== null &&
          [checkInTarget(month), ...ids].some((target) => outbox.outbox.waitsFor(target));
        if (outbox && (outbox.offline || (waits && !first.unseen))) {
          const result = await keep(
            first.unseen ? checkInEdit(queryClient, month, body, steps, details) : first.edit,
          );
          if (!outbox.offline) {
            void outbox.outbox.flush();
          }
          return result;
        }
        if (first.unseen || first.unversioned) {
          const latest = await readMonthAgain(queryClient);
          if (!latest) {
            return first.unseen ? ended("failed") : keep(first.edit);
          }
          if (look().unseen) {
            return changed(latest);
          }
        }
        let sending = first.edit;
        const put = async () => {
          const { edit, condition } = look();
          sending = edit;
          landSnapshot(queryClient, await putSnapshot(api, month, body, condition));
          return saved("sent", edit);
        };
        try {
          try {
            return await put();
          } catch (error) {
            if (!isMonthConflict(error)) {
              throw error;
            }
          }
          const latest = await readMonthAgain(queryClient);
          if (!latest) {
            return ended("failed");
          }
          return look().unseen ? changed(latest) : await put();
        } catch (error) {
          if (!cannotReach(error)) {
            return ended("failed");
          }
          // Flump could not be reached (the network may be up): kept with the month's versions as
          // read, so answers whose save landed with the answer lost merge as already there.
          return keep(sending);
        }
      };
      const result = queue.current.then(run, run);
      queue.current = result;
      return result;
    },
    [api, details, month, onReadAgain, outbox, queryClient],
  );

  return {
    save: useCallback(
      (steps, values, answered) =>
        // Built when its turn comes, not when queued: the answers saved before it are known then.
        send(() => checkInPayload(steps, values, answered(), { withSource: true }), steps),
      [send],
    ),
    finish: useCallback(() => send(() => ({ values: [], complete: true }), []), [send]),
  };
}
