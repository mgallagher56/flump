import type { AppLock } from "../auth/deviceLock";
import { sessionHoldsData } from "../auth/sessionMachine";
import type { SessionState } from "../auth/sessionMachine";
import { lockHidesShell } from "../auth/useAppLock";
import type { AppStateModule } from "./connectivity";

export interface AppInFront {
  wait(): Promise<void>;
  watch(): () => boolean;
}

interface AppInFrontDeps {
  appState: AppStateModule;
  session: {
    getState: () => Pick<SessionState, "status">;
    subscribe(listener: () => void): () => void;
  };
  lock?: Pick<AppLock, "getPhase" | "subscribe">;
}

export function createAppInFront({ appState, session, lock }: AppInFrontDeps): AppInFront {
  const isLocked = () =>
    lock !== undefined &&
    sessionHoldsData(session.getState().status) &&
    lockHidesShell(lock.getPhase());
  const isInFront = () => appState.currentState === "active" && !isLocked();

  return {
    wait() {
      if (isInFront()) {
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        const checkOnceLockHasHeard = () =>
          setTimeout(() => {
            if (isInFront()) {
              subscription.remove();
              stopSession();
              stopLock?.();
              resolve();
            }
          }, 0);
        const subscription = appState.addEventListener("change", checkOnceLockHasHeard);
        const stopSession = session.subscribe(checkOnceLockHasHeard);
        const stopLock = lock?.subscribe(checkOnceLockHasHeard);
      });
    },
    watch() {
      let hasLeft = appState.currentState === "background";
      const subscription = appState.addEventListener("change", (state) => {
        hasLeft ||= state === "background";
      });
      return () => {
        subscription.remove();
        return hasLeft;
      };
    },
  };
}
