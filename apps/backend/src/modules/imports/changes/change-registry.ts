import { ChangeKind } from "@flump/api-contract";
import type { ChangeHandler } from "./change-handler";
import { workLogHandler } from "./handlers/work-log.handler";

/**
 * Every kind a change set can hold, with its handler. A const map, not Nest DI: handlers are
 * stateless and take the caller's EntityManager. A kind joins `CHANGE_KINDS` in the contract and
 * this map in the same release.
 */
const CHANGE_REGISTRY: Record<ChangeKind, ChangeHandler> = {
  work_log: workLogHandler,
};

/** The handler for a kind name from the wire, or undefined when this server has none. */
export function handlerFor(kind: string): ChangeHandler | undefined {
  const known = ChangeKind.safeParse(kind);
  return known.success ? CHANGE_REGISTRY[known.data] : undefined;
}
