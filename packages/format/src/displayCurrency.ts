/**
 * The currency amounts are shown in: one per person, set from their profile, and nothing here converts
 * (plan "Opening Flump beyond the UK", owner 21 Dec 2026). Every formatter and every piece of copy
 * that names an amount reads it from here at the moment it writes the words, so no caller has to
 * pass it down and none can forget to.
 *
 * In a browser and on the phone there is one person, so there is one value. A server answers many
 * people at once: `@flump/format/server` gives each request its own holder, and outside a request
 * the currency is the default and cannot be changed.
 *
 * Copy read once when a module loads would keep the currency of that moment. Write such copy as a
 * getter or a function.
 */
export const DEFAULT_CURRENCY = "GBP";

export interface CurrencyHolder {
  currency: string;
}

interface DisplayCurrencyState {
  shared: CurrencyHolder;
  /** Set on a server: the current request's holder, or undefined outside a request. */
  requestHolder?: () => CurrencyHolder | undefined;
}

// Kept on globalThis, not in this module: a server can load both the built file and the source of
// this package (the "import" and "module" export conditions), and both must see the same currency.
const processWide: typeof globalThis & { flumpDisplayCurrency?: DisplayCurrencyState } = globalThis;

function state(): DisplayCurrencyState {
  processWide.flumpDisplayCurrency ??= { shared: { currency: DEFAULT_CURRENCY } };
  return processWide.flumpDisplayCurrency;
}

/** The code when Intl accepts it, otherwise the default. */
export function validCurrency(code: string | null | undefined): string {
  if (!code) {
    return DEFAULT_CURRENCY;
  }
  try {
    new Intl.NumberFormat("en-GB", { style: "currency", currency: code });
    return code.toUpperCase();
  } catch {
    return DEFAULT_CURRENCY;
  }
}

/** The ISO 4217 code of the currency amounts are shown in now. */
export function displayCurrency(): string {
  const { shared, requestHolder } = state();
  return requestHolder ? (requestHolder()?.currency ?? DEFAULT_CURRENCY) : shared.currency;
}

/**
 * Sets the person's currency, from their profile; nothing saved or an unknown code is the default.
 * On a server it sets the current request's currency only, and does nothing outside a request.
 */
export function setDisplayCurrency(code: string | null | undefined): void {
  const { shared, requestHolder } = state();
  const holder = requestHolder ? requestHolder() : shared;
  if (holder) {
    holder.currency = validCurrency(code);
  }
}

/** Installed once by `@flump/format/server`: where to find the current request's currency. */
export function readCurrencyPerRequest(requestHolder: () => CurrencyHolder | undefined): void {
  state().requestHolder = requestHolder;
}
