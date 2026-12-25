import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { changeAccessPath } from "./viewAccess";
import { keepViewAccessDraft, takeViewAccessDraft } from "./viewAccessDraft";
import type { ViewAccessDraft } from "./viewAccessDraft";

/**
 * The ticks kept over "Sign in again", or null. Signing in comes back to the give page only
 * (`ALLOWED_RETURN_PATHS` is a fixed list), so a change that was under way goes on to its own page.
 */
export function useViewAccessDraft(accessId: string | null): ViewAccessDraft | null {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<ViewAccessDraft | null>(null);
  useEffect(() => {
    const kept = takeViewAccessDraft();
    if (kept === null) {
      return;
    }
    if (kept.accessId === accessId) {
      setDraft(kept);
    } else if (kept.accessId !== null) {
      keepViewAccessDraft(kept);
      void navigate(changeAccessPath(kept.accessId), { replace: true });
    }
  }, [accessId, navigate]);
  return draft;
}
