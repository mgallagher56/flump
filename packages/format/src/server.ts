/// <reference types="node" />
import { AsyncLocalStorage } from "node:async_hooks";
import { DEFAULT_CURRENCY, readCurrencyPerRequest, validCurrency } from "./displayCurrency.js";
import type { CurrencyHolder } from "./displayCurrency.js";

// One storage per process, for the reason displayCurrency.ts gives for its state.
const processWide: typeof globalThis & {
  flumpRequestCurrency?: AsyncLocalStorage<CurrencyHolder>;
} = globalThis;

function storage(): AsyncLocalStorage<CurrencyHolder> {
  if (!processWide.flumpRequestCurrency) {
    const created = new AsyncLocalStorage<CurrencyHolder>();
    processWide.flumpRequestCurrency = created;
    readCurrencyPerRequest(() => created.getStore());
  }
  return processWide.flumpRequestCurrency;
}

storage();

/**
 * Runs `work` with its own display currency, seen by everything it calls and awaits and by nothing
 * else running at the same time. `setDisplayCurrency` inside it changes this run's currency only.
 */
export function withDisplayCurrency<T>(currency: string | null | undefined, work: () => T): T {
  return storage().run({ currency: validCurrency(currency ?? DEFAULT_CURRENCY) }, work);
}
