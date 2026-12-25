import { useEffect, useEffectEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useHydrated } from "~/hooks/useHydrated";
import { changeAccessPath } from "./viewAccess";
import {
  dropViewAccessDraft,
  markedDraft,
  readViewAccessDraft,
  viewAccessDraftFrom,
} from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

export interface ViewAccessDraftPage {
  /** The server's mark for the signed-in person. Another person's draft is dropped. */
  personMark: string | null;
  /** The access this page changes, or null where a new one is given. */
  accessId: string | null;
  /** The accesses there are now, whose own page a draft may go on to. None from a change page. */
  accessIds?: ReadonlyArray<string>;
}

const NONE: ReadonlyArray<string> = [];

/**
 * The ticks kept over "Sign in again", or null. The page must first draw what the server drew,
 * which has none, so the route gives the page a new key once hydrated (`useHydrated`) and they are
 * read then. Signing in comes back to the give page only (`ALLOWED_RETURN_PATHS` is a fixed list),
 * so a change that was under way goes on to its own page, with the ticks in the history entry.
 *
 * Whatever is kept is removed as soon as either page has read it, used or not. A draft for an access
 * that is gone would otherwise send every visit to the give page away again.
 */
export function useViewAccessDraft({
  personMark,
  accessId,
  accessIds = NONE,
}: ViewAccessDraftPage): ViewAccessDraft | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  const handedOn: unknown = location.state;
  const hydrated = useHydrated();
  const [kept] = useState(() =>
    hydrated
      ? (viewAccessDraftFrom(handedOn, personMark) ?? readViewAccessDraft(personMark))
      : null,
  );
  const mine = kept?.accessId === accessId ? kept : null;
  const follow =
    mine === null && kept?.accessId != null && accessIds.includes(kept.accessId) ? kept : null;
  const settle = useEffectEvent(() => {
    if (!hydrated) {
      return;
    }
    dropViewAccessDraft();
    if (follow?.accessId != null && personMark !== null) {
      void navigate(changeAccessPath(follow.accessId), {
        replace: true,
        state: markedDraft(follow, personMark),
      });
    } else if (handedOn !== null) {
      // Reloading the page must not put the ticks back.
      void navigate(pathname, { replace: true, state: null });
    }
  });
  // Once, when they have been read: ticks kept later, on the way to signing in, are for after it.
  useEffect(() => settle(), []);
  return mine;
}
