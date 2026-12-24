import type { FeatureKey } from "@flump/api-contract";
import type { ExampleId } from "@flump/copy/example";
import { createContext, useContext } from "react";
import { SETTINGS_PAGES } from "./navItems";
import type { MorePage } from "./navItems";

/**
 * Looking around with an example before making an account (owner, 24 December 2026). Null in the
 * signed-in app. `ExampleShell` provides it.
 */
export interface ExampleMode {
  readonly id: ExampleId;
  readonly offered: ReadonlyArray<ExampleId>;
  pick: (id: ExampleId) => void;
  createAccount: () => void;
}

export const ExampleContext = createContext<ExampleMode | null>(null);

export function useExample(): ExampleMode | null {
  return useContext(ExampleContext);
}

/** Whether to tag what is part of Flump Plus: only in an example, once Plus is open to everyone. */
export const isPlusTagged = (
  example: ExampleMode | null,
  features: ReadonlyArray<FeatureKey> | null | undefined,
): boolean => example !== null && features?.includes("plus") === true;

/** The signed-in routes that only show things. Every other one is a form or a setting. */
const OPENS_IN_EXAMPLE: ReadonlySet<string> = new Set([
  "(tabs)",
  "accounts/[id]",
  "accounts/history",
  "accounts/your-year",
  "page/[key]",
  "calculators/[slug]",
  "learn/[slug]",
  "+not-found",
]);

/** Whether a route opens in an example. The rest say so instead, so a new one is closed until listed. */
export const opensInExample = (routeName: string): boolean => OPENS_IN_EXAMPLE.has(routeName);

/**
 * Connect AI's row in the menus. In the signed-in app it is opened from Settings, which an example
 * does not open.
 */
export function exampleMenuPages(
  example: ExampleMode | null,
  features: ReadonlyArray<FeatureKey> | null | undefined,
): ReadonlyArray<MorePage> {
  return example !== null && features?.includes("connectAi") === true
    ? SETTINGS_PAGES.filter(({ key }) => key === "connectAi")
    : [];
}
