import { withDisplayCurrency } from "@flump/format/server";
import type { MiddlewareFunction } from "react-router";

/**
 * Gives each request its own display currency (`@flump/format`), so two people's pages drawn at
 * the same moment never share one. It starts as the default; `loadRootProfile` sets the person's
 * once their profile is read. First in the root middleware, so the gates, the loaders and the
 * page's own render all run inside it.
 */
export const displayCurrencyMiddleware: MiddlewareFunction<Response> = (_args, next) =>
  withDisplayCurrency(null, next);
