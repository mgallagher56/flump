import type { PageName } from "../pageSet";
import { isAreaOpen, isBudgetForTwoOpen, isGroupExpensesOpen } from "./openAreas";

/** The page components that show only while their feature's rollout switch is on. */
export type SwitchedPageName = Extract<
  PageName,
  "GroupExpensesPage" | "SelfEmployedPage" | "ForTwoPage"
>;

/** A feature page that waits for its own rollout switch. */
export interface SwitchedPage {
  /** The component `App.tsx` renders at `path`. */
  page: SwitchedPageName;
  path: `/features/${string}`;
  /** The app's own name for the feature: the menu, the footer and its home tile. */
  name: string;
  /** One line under the name in the desktop Features menu. */
  menuDescription: string;
  /** Whether everyone has the feature. Read on each call, never once at load. */
  isOpen: () => boolean;
}

export const GROUP_EXPENSES: SwitchedPage = {
  page: "GroupExpensesPage",
  path: "/features/group-expenses",
  name: "Group expenses",
  menuDescription: "Share costs with other people",
  isOpen: isGroupExpensesOpen,
};

export const SELF_EMPLOYED: SwitchedPage = {
  page: "SelfEmployedPage",
  path: "/features/self-employed",
  name: "Working for yourself",
  menuDescription: "Hours, invoices and your tax estimate",
  isOpen: () => isAreaOpen("workLog"),
};

/** The household feature. Not Flump Plus for two, which is only a way to pay. */
export const BUDGET_FOR_TWO: SwitchedPage = {
  page: "ForTwoPage",
  path: "/features/for-two",
  name: "A budget for two",
  menuDescription: "See the costs you choose to share",
  isOpen: isBudgetForTwoOpen,
};

/** Every such page, in the order the menu, the footer and the home tiles show them. */
export const SWITCHED_PAGES: ReadonlyArray<SwitchedPage> = [
  SELF_EMPLOYED,
  GROUP_EXPENSES,
  BUDGET_FOR_TWO,
];

/**
 * The switched pages that are open. The route, the 404 status, the sitemap, the prerender, the
 * menu, the footer and the home tiles all read this, so a closed page is missing from all of them.
 * Pure data (no React), so the server can read it. Every page loads this file: keep it small.
 */
export const openPages = (): ReadonlyArray<SwitchedPage> =>
  SWITCHED_PAGES.filter((page) => page.isOpen());
