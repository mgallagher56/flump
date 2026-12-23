import { lazy } from "react";
import type { FC, LazyExoticComponent } from "react";
import type { MortgageBesidePensionProps } from "./MortgageBesidePension";

/**
 * "Overpay beside a pension", loaded with the what-if zone and only where its area is on, so its
 * sums stay out of the page's first load (`scripts/check-web-weight.ts`). Render it inside
 * `<Suspense>`.
 */
export const LazyMortgageBesidePension: LazyExoticComponent<FC<MortgageBesidePensionProps>> = lazy(
  async () => {
    const module = await import("./MortgageBesidePension");
    return { default: module.MortgageBesidePension };
  },
);
