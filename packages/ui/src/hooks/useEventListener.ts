import { useEffect, useEffectEvent } from "react";

/** Calls `handler`, always the latest one, on a page event for as long as `enabled` is true. */
export function useEventListener<Type extends keyof DocumentEventMap>(
  on: "document",
  type: Type,
  handler: (event: DocumentEventMap[Type]) => void,
  enabled?: boolean,
): void;
export function useEventListener<Type extends keyof WindowEventMap>(
  on: "window",
  type: Type,
  handler: (event: WindowEventMap[Type]) => void,
  enabled?: boolean,
): void;
export function useEventListener(
  on: "document" | "window",
  type: string,
  handler: (event: Event) => void,
  enabled = true,
): void {
  const heard = useEffectEvent(handler);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const page = on === "window" ? window : document;
    const listener = (event: Event) => heard(event);
    page.addEventListener(type, listener);
    return () => page.removeEventListener(type, listener);
  }, [on, type, enabled]);
}
