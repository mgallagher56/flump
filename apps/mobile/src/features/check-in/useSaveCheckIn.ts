/**
 * How the check-in saves (plan 9.6): each answer is one `PUT /snapshots/:month` with the body the
 * engine's `checkInPayload` builds, so it carries `checkIn: true` (the server records the month as
 * started) and `complete: true` once every account has a figure. Saves run one at a time, in order,
 * so each payload knows what was saved before it, as on web. A failure resolves false: the caller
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
import { putSnapshot } from "../../data/checkIn";
import { checkInEdit, checkInTarget, landSnapshot } from "../../data/checkInEdit";
import { cannotReach } from "../../data/outbox";
import { useOutboxContext } from "../../data/OutboxProvider";

/**
 * How a save ended: sent (Flump has it), kept (kept on the phone and shown, to send when Flump
 * answers: offline, or Flump could not be reached) or failed (nothing changed).
 */
type CheckInSaveResult = "sent" | "kept" | "failed";

export interface SaveCheckIn {
  /** Saves some answers. `answered` reads the accounts saved in this check-in when the save runs. */
  save(
    steps: ReadonlyArray<CheckInStep>,
    values: ReadonlyArray<CheckInValue>,
    answered: () => ReadonlySet<string>,
  ): Promise<CheckInSaveResult>;
  /** Marks the month done when every account already had a figure (web's "Finish check-in"). */
  finish(): Promise<CheckInSaveResult>;
}

export function useSaveCheckIn(month: string): SaveCheckIn {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const send = useCallback(
    (payload: () => SnapshotPayload, steps: ReadonlyArray<CheckInStep>) => {
      const run = async (): Promise<CheckInSaveResult> => {
        const body = payload();
        // Offline, or behind a change to this month still waiting: kept, and sent in turn.
        const later =
          outbox && (outbox.offline || outbox.outbox.waitsFor(checkInTarget(month)))
            ? outbox.outbox
            : null;
        if (later) {
          try {
            await later.update(checkInEdit(queryClient, month, body, steps));
          } catch {
            return "failed";
          }
          if (!outbox?.offline) {
            void later.flush();
          }
          return "kept";
        }
        try {
          landSnapshot(queryClient, await putSnapshot(api, month, body));
          return "sent";
        } catch (error) {
          if (!outbox || !cannotReach(error)) {
            return "failed";
          }
          // Flump could not be reached (the network may be up): kept with the month's versions as
          // read, so answers whose save landed with the answer lost merge as already there.
          try {
            await outbox.outbox.update(checkInEdit(queryClient, month, body, steps));
            return "kept";
          } catch {
            return "failed";
          }
        }
      };
      const result = queue.current.then(run, run);
      queue.current = result;
      return result;
    },
    [api, month, outbox, queryClient],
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
