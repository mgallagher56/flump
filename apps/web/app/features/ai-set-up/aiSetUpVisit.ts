import { useSyncExternalStore } from "react";
import { AI_SET_UP_VISIT_KEY } from "~/utils/userStorage";

export interface AiSetUpVisit {
  readonly app: string | null;
  readonly agreed: boolean;
  readonly finishing: boolean;
}

const NEW_VISIT: AiSetUpVisit = { app: null, agreed: false, finishing: false };

const listeners = new Set<() => void>();
let held: string | null = null;

const read = (): string | null => {
  try {
    return window.sessionStorage.getItem(AI_SET_UP_VISIT_KEY) ?? held;
  } catch {
    return held;
  }
};

const write = (next: string | null) => {
  held = null;
  try {
    if (next === null) {
      window.sessionStorage.removeItem(AI_SET_UP_VISIT_KEY);
    } else {
      window.sessionStorage.setItem(AI_SET_UP_VISIT_KEY, next);
    }
  } catch {
    held = next;
  }
  for (const listener of listeners) {
    listener();
  }
};

const parse = (saved: string | null, userId: string): AiSetUpVisit => {
  if (saved === null) {
    return NEW_VISIT;
  }
  try {
    const visit: unknown = JSON.parse(saved);
    if (
      typeof visit !== "object" ||
      visit === null ||
      !("userId" in visit) ||
      visit.userId !== userId
    ) {
      return NEW_VISIT;
    }
    return {
      app: "app" in visit && typeof visit.app === "string" ? visit.app : null,
      agreed: "agreed" in visit && visit.agreed === true,
      finishing: "finishing" in visit && visit.finishing === true,
    };
  } catch {
    return NEW_VISIT;
  }
};

export const updateAiSetUpVisit = (userId: string, change: Partial<AiSetUpVisit>): void =>
  write(JSON.stringify({ ...parse(read(), userId), ...change, userId }));

export const forgetAiSetUpVisit = (): void => write(null);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const NOT_READ = "";

export function useAiSetUpVisit(userId: string): AiSetUpVisit | null {
  const saved = useSyncExternalStore(
    subscribe,
    () => read(),
    () => NOT_READ,
  );
  return saved === NOT_READ ? null : parse(saved, userId);
}
