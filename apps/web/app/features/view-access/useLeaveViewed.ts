import { leftMessage } from "@flump/copy/viewAccess";
import { useOptionalToast } from "@repo/ui";
import { useEffect, useEffectEvent, useRef } from "react";
import { useViewAccessWrite, viewAccessBody } from "./useViewAccessWrite";
import { VIEW_ACCESS_INTENT } from "./viewAccess";

/** The person somebody stops looking at. */
interface Left {
  id: string;
  name?: string | null;
}

/**
 * Stops looking at somebody's finances, and says once it is done that they are no longer seen. A
 * toast, because their page and their row are gone by then, and it names nobody in an address.
 */
export function useLeaveViewed(onLeft?: () => void) {
  const { send, pending, error, answer } = useViewAccessWrite();
  const toast = useOptionalToast()?.toast;
  const left = useRef<Left | null>(null);
  const sayLeft = useEffectEvent(() => {
    if (left.current !== null) {
      toast?.({ title: leftMessage(left.current.name ?? null), tone: "positive" });
      left.current = null;
      onLeft?.();
    }
  });
  useEffect(() => {
    if (answer?.done === "left") {
      sayLeft();
    }
  }, [answer]);
  return {
    pending,
    error,
    leave: (person: Left) => {
      left.current = person;
      send(viewAccessBody(VIEW_ACCESS_INTENT.leave, { id: person.id }));
    },
  };
}
