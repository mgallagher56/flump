import { lazy } from "react";
import type { FC, LazyExoticComponent } from "react";
import type { MortgageEditDialogProps } from "./MortgageEditDialog";

/**
 * The mortgage form, loaded on first open, so its fields and date picker stay out of the page's
 * first load (`scripts/check-web-weight.ts`). Render it inside `<Suspense>`, only once asked for.
 */
export const LazyMortgageEditDialog: LazyExoticComponent<FC<MortgageEditDialogProps>> = lazy(
  async () => {
    const module = await import("./MortgageEditDialog");
    return { default: module.MortgageEditDialog };
  },
);
