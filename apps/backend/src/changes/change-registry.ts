import { ChangeKind } from "@flump/api-contract";
import { Global, Module } from "@nestjs/common";
import type { DynamicModule } from "@nestjs/common";
import type { ChangeHandler } from "./change-handler";

/**
 * Every kind a change set can hold, with its handler. The composition root builds it as a const
 * map typed `Record<ChangeKind, ChangeHandler>`, so a kind added to `CHANGE_KINDS` in the contract
 * without a handler fails to compile. Handlers stay stateless and take the caller's EntityManager.
 */
export type ChangeHandlers = Readonly<Record<ChangeKind, ChangeHandler>>;

/** The DI token of the composition root's `ChangeHandlers` map. */
export const CHANGE_HANDLERS = "CHANGE_HANDLERS";

/** The handler for a kind name from the wire, or undefined when this server has none. */
export function handlerFor(handlers: ChangeHandlers, kind: string): ChangeHandler | undefined {
  const known = ChangeKind.safeParse(kind);
  return known.success ? handlers[known.data] : undefined;
}

/** Provides the composition root's handler map under `CHANGE_HANDLERS`, to every module. */
@Global()
@Module({})
export class ChangeHandlersModule {
  static forRoot(handlers: ChangeHandlers): DynamicModule {
    return {
      module: ChangeHandlersModule,
      providers: [{ provide: CHANGE_HANDLERS, useValue: handlers }],
      exports: [CHANGE_HANDLERS],
    };
  }
}
