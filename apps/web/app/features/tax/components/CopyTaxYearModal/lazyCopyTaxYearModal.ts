import { lazy } from "react";
import type { FC, LazyExoticComponent } from "react";
import type { CopyTaxYearModalProps } from "./CopyTaxYearModal";

const load = async () => await import("./CopyTaxYearModal");

/**
 * Fetches the dialog once the page has drawn, so it is there when "Copy from last year" is chosen,
 * even if the connection has dropped since. A failure here is not shown: opening it asks again.
 */
export const preloadCopyTaxYearModal = (): void => {
  load().catch(() => undefined);
};

/**
 * The copy dialog, loaded after the page or on first open, so its table and fields stay out of the
 * page's first load (`scripts/check-web-weight.ts`). Render it inside `<Suspense>`, only once asked for.
 */
export const LazyCopyTaxYearModal: LazyExoticComponent<FC<CopyTaxYearModalProps>> = lazy(
  async () => {
    const module = await load();
    return { default: module.CopyTaxYearModal };
  },
);
