import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { useOptionalToast } from "@repo/ui";
import { useCallback } from "react";

export function useCopyText(): (text: string, done: string) => Promise<boolean> {
  const toast = useOptionalToast()?.toast;
  return useCallback(
    async (text, done) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        toast?.({ title: AI_SET_UP.connect.copyFailed, tone: "danger" });
        return false;
      }
      toast?.({ title: done, tone: "positive" });
      return true;
    },
    [toast],
  );
}
