import { useEffect, useRef, useState } from "react";
import type { WebSignInState } from "./signInLimits";
import { hearWatchStart, watchSignIn } from "./signInWatch";
import type { SignOutWarningKind } from "./signInWatch";

export function useSignInWatch(
  signIn: WebSignInState | undefined,
  { onEnd, onNoLongerKept }: { onEnd: () => void; onNoLongerKept: () => void },
): {
  warning: SignOutWarningKind | null;
  stay: () => void;
} {
  const [warning, setWarning] = useState<SignOutWarningKind | null>(null);
  const watch = useRef<ReturnType<typeof watchSignIn> | null>(null);
  const [endsAt] = useState(() => Date.now() + (signIn?.endsInMs ?? 0));
  const isKept = signIn?.isKept === true;
  const isWatched = signIn !== undefined && !signIn.isKept;

  useEffect(() => {
    if (!isWatched) {
      return;
    }
    const watching = watchSignIn({ endsAt, onWarning: setWarning, onEnd });
    watch.current = watching;
    return () => {
      watching.stop();
      watch.current = null;
      setWarning(null);
    };
  }, [isWatched, endsAt, onEnd]);

  useEffect(() => (isKept ? hearWatchStart(onNoLongerKept) : undefined), [isKept, onNoLongerKept]);

  return { warning, stay: () => watch.current?.stay() };
}
