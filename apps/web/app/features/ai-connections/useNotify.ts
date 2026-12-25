import { useOptionalToast } from "@repo/ui";
import { useCallback } from "react";

/** A positive toast through the app's ToastProvider; a no-op without one (isolated tests). */
export const useNotify = () => {
  const toast = useOptionalToast()?.toast;
  return useCallback((title: string) => toast?.({ title, tone: "positive" }), [toast]);
};
