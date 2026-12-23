import { lazy } from "react";
import type { FC, LazyExoticComponent } from "react";
import type { OverpayVsSaveCompareProps } from "./OverpayVsSaveCompare";

/**
 * "Overpay or save", behind a tab of the what-if zone that starts closed, so it stays out of the
 * page's first load (`scripts/check-web-weight.ts`). Render it inside `<Suspense>`.
 */
export const LazyOverpayVsSaveCompare: LazyExoticComponent<FC<OverpayVsSaveCompareProps>> = lazy(
  async () => {
    const module = await import("./OverpayVsSaveCompare");
    return { default: module.OverpayVsSaveCompare };
  },
);
