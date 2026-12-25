import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { changeAccessPath } from "./viewAccess";
import { keepViewAccessDraft, takeViewAccessDraft } from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

/**
 * The ticks kept over "Sign in again", or null. Read once, as the page first draws in the browser:
 * the route gives the page a new key then (`useHydrated`), because the server has none to draw.
 * Signing in comes back to the give page only (`ALLOWED_RETURN_PATHS` is a fixed list), so a change
 * that was under way goes on to its own page.
 */
export function useViewAccessDraft(accessId: string | null): ViewAccessDraft | null {
  const navigate = useNavigate();
  const [kept] = useState(() => takeViewAccessDraft());
  const elsewhere = kept !== null && kept.accessId !== null && kept.accessId !== accessId;
  useEffect(() => {
    if (elsewhere && kept.accessId !== null) {
      keepViewAccessDraft(kept);
      void navigate(changeAccessPath(kept.accessId), { replace: true });
    }
  }, [elsewhere, kept, navigate]);
  return kept?.accessId === accessId ? kept : null;
}
