import { SAVE } from "@flump/copy/settings";
/**
 * How the Profile page saves (E12 S9, plan 9.10), as web's Profile tab: every change saves at once.
 * While a save runs the control shows the new value; once it ends the control shows whatever the
 * profile query then holds: the saved answer, the old value after a failure, or the profile read
 * again after a 412. Each group says what went wrong in web's words; a save says "Saved".
 */
import { useCallback, useRef, useState } from "react";
import { OFFLINE_EDITS } from "../../copy/offline";
import { useSaveProfile } from "../../data/profile";
import type { ProfileUpdate } from "../../data/profile";

/** What is saved together, each group with its own error line; `yourYear` is that page's own. */
type ProfileGroup =
  | "details"
  | "home"
  | "homeCharts"
  | "view"
  | "picture"
  | "basics"
  | "netWorth"
  | "checkIn"
  | "sections"
  | "phoneTabs"
  | "quickActions"
  | "yourYear"
  | "yearStart";

export interface ProfileSaves {
  /** The values being saved, shown in place of the saved ones until the save ends. */
  readonly pending: Partial<ProfileUpdate>;
  /** Groups with a save running: their controls ignore presses until it ends (web's aria-disabled). */
  readonly busy: ReadonlySet<ProfileGroup>;
  /** What went wrong, per group. */
  readonly errors: Partial<Record<ProfileGroup, string>>;
  /** "Saved" after the latest save that worked, with a count so a second "Saved" is read again. */
  readonly toast: { readonly message: string; readonly count: number } | null;
  /** Forgets the message once it has gone, so the page keeps no room for it. */
  readonly clearToast: () => void;
  /** The connection dropped (E12 S7 follow-up): `save` sends nothing and resolves false. */
  readonly offline?: boolean;
  /**
   * Saves one change for a group. Resolves true when it was saved. `failedMessage` is the group's
   * own words for a failure (web's); `savedMessage` stands in for "Saved". `online`: never kept on
   * the phone to send later.
   */
  save(
    group: ProfileGroup,
    update: ProfileUpdate,
    failedMessage?: string,
    options?: { savedMessage?: string; online?: boolean },
  ): Promise<boolean>;
}

/**
 * A save that worked says "Saved"; one kept on the phone (offline, or Flump could not be reached
 * with the network up) says it is kept here and sent on reconnect. By what happened to the save,
 * never by the connection.
 */
export function useProfileSaves(): ProfileSaves {
  const saveProfile = useSaveProfile();
  const [pending, setPending] = useState<Partial<ProfileUpdate>>({});
  const [busy, setBusy] = useState<ReadonlySet<ProfileGroup>>(new Set());
  const [errors, setErrors] = useState<Partial<Record<ProfileGroup, string>>>({});
  const [toast, setToast] = useState<ProfileSaves["toast"]>(null);
  const saved = useRef(0);

  const save = useCallback<ProfileSaves["save"]>(
    async (
      group,
      update,
      failedMessage = SAVE.failed,
      { savedMessage = SAVE.saved, online = false } = {},
    ) => {
      const keys = Object.keys(update) as Array<keyof ProfileUpdate>;
      setPending((p) => ({ ...p, ...update }));
      setBusy((b) => new Set(b).add(group));
      setErrors(({ [group]: _cleared, ...rest }) => rest);
      const result = await saveProfile(update, { online });
      setPending((p) => {
        const next = { ...p };
        for (const key of keys) {
          if (next[key] === update[key]) {
            delete next[key];
          }
        }
        return next;
      });
      setBusy((b) => {
        const next = new Set(b);
        next.delete(group);
        return next;
      });
      if (result === "saved" || result === "kept") {
        saved.current += 1;
        setErrors(({ [group]: _mended, ...rest }) => rest);
        setToast({
          message: result === "kept" ? OFFLINE_EDITS.kept : savedMessage,
          count: saved.current,
        });
        return true;
      }
      setToast(null);
      setErrors((e) => ({ ...e, [group]: result === "conflict" ? SAVE.conflict : failedMessage }));
      return false;
    },
    [saveProfile],
  );

  const clearToast = useCallback(() => setToast(null), []);

  return { pending, busy, errors, toast, clearToast, save };
}
