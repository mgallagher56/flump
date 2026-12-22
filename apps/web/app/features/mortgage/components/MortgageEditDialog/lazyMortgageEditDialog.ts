import { lazy } from "react";
import type { FC, LazyExoticComponent } from "react";
import type { MortgageEditDialogProps } from "./MortgageEditDialog";

const load = async () => await import("./MortgageEditDialog");

/**
 * Fetches the form once the page has drawn, so it is there when Edit is pressed, even if the
 * connection has dropped or a new release has replaced the file since. A failure here is not
 * shown: opening the form asks for it again.
 */
export const preloadMortgageEditDialog = (): void => {
  load().catch(() => undefined);
};

/**
 * The mortgage form, loaded after the page or on first open, so its fields and date picker stay out of the page's
 * first load (`scripts/check-web-weight.ts`). Render it inside `<Suspense>`, only once asked for.
 */
export const LazyMortgageEditDialog: LazyExoticComponent<FC<MortgageEditDialogProps>> = lazy(
  async () => {
    const module = await load();
    return { default: module.MortgageEditDialog };
  },
);
