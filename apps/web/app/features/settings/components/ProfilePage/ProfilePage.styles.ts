import { cva } from "@repo/ui/styled-system/css";

/**
 * The page renders through `PageBody` (R2-9) and its sections through `ProfileSections`, so it
 * has no layout of its own; this recipe marks the page root for tests and future tweaks.
 */
export const profilePageRoot = cva({ base: { minWidth: 0 } });
