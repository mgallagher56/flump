import { lazy } from "react";

/**
 * The "Send feedback" dialog, loaded on first open. The All features grid and the footer are on every
 * signed-in page, so the form, its select and its route types stay out of the first load
 * (UX-GUIDELINES AT9, `scripts/check-web-weight.ts`). Render it inside `<Suspense>`, only while open.
 */
export const LazySendFeedbackDialog = lazy(async () => {
  const module = await import("./components/SendFeedbackDialog/SendFeedbackDialog");
  return { default: module.SendFeedbackDialog };
});
