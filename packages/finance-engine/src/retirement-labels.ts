/**
 * Retirement plan field labels that other pages repeat (web's change review names a staged plan
 * field as the plan form does). Plain strings with no imports, so a page that needs only a label
 * does not load the plan's sums through `retirement-page.ts`, which re-exports them.
 */

/** Field label for the age your retirement money should last until (owner decision, 5 Dec 2026). */
export const PLAN_TO_AGE_LABEL = "How long should your money last?";
