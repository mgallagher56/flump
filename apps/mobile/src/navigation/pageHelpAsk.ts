/**
 * Where "Ask about this page" comes into the page help (in-app AI questions). `PageHelp` sits in
 * `AppHeader`, which the signed-out calculators draw too, and they must reach no API, session or
 * cache code (`signedOutCalculators.test.tsx`). So the help names no data module: the signed-in
 * layout provides the section here, and a help with none (signed out, the gallery) has no section.
 */
import { ASK_QUESTIONS } from "@flump/finance-engine";
import type { AskPage } from "@flump/finance-engine";
import { createContext } from "react";
import type { ReactNode } from "react";

/** Draws the section a signed-in page help shows after its points, for a page with questions. */
export const PageHelpAskContext = createContext<((page: AskPage) => ReactNode) | null>(null);

/** Whether a page help's page has preset questions in finance-engine's catalogue (`AskPage`). */
export function isAskPage(page: string): page is AskPage {
  return Object.values(ASK_QUESTIONS).some((q) => q.page === page);
}
