import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useHydrated } from "~/hooks/useHydrated";
import { changeAccessPath } from "./viewAccess";
import { dropViewAccessDraft, readViewAccessDraft } from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

/**
 * The ticks kept over "Sign in again", or null. The page must first draw what the server drew,
 * which has none, so the route gives the page a new key once hydrated (`useHydrated`) and they are
 * read then. Signing in comes back to the give page only (`ALLOWED_RETURN_PATHS` is a fixed list),
 * so a change that was under way goes on to its own page, which reads them there.
 */
export function useViewAccessDraft(accessId: string | null): ViewAccessDraft | null {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const [kept] = useState(() => (hydrated ? readViewAccessDraft() : null));
  const goTo = kept !== null && kept.accessId !== accessId ? kept.accessId : null;
  useEffect(() => {
    if (goTo !== null) {
      void navigate(changeAccessPath(goTo), { replace: true });
    } else if (kept !== null) {
      dropViewAccessDraft();
    }
  }, [goTo, kept, navigate]);
  return kept?.accessId === accessId ? kept : null;
}
