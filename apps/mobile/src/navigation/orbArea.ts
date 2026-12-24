import type { OrbArea } from "../components/OrbGroup/OrbGroup.styles";

/** The More pages' keys (navItems) whose web page has an area of its own; the rest are `other`. */
const PAGE_AREAS: Readonly<Record<string, OrbArea>> = {
  takeHome: "pay",
  tax: "pay",
  invoicing: "pay",
  business: "pay",
  debt: "debt",
  mortgage: "mortgage",
  // Web's areaFor puts /app/mortgage-estimates under mortgage (S22).
  "mortgage-estimates": "mortgage",
  savings: "savings",
  splitCosts: "budget",
  yearPlan: "budget",
  plans: "budget",
  pension: "pension",
  retirement: "pension",
  connectAi: "settings",
  whatYouUse: "settings",
};

/** The tabs' route files (navItems `routeName`) and their areas. */
const TAB_AREAS: Readonly<Record<string, OrbArea>> = {
  index: "home",
  accounts: "accounts",
  budget: "budget",
  pay: "pay",
  tax: "pay",
  savings: "savings",
  pension: "pension",
  retirement: "pension",
  debt: "debt",
  mortgage: "mortgage",
};

/**
 * The area of a signed-in route, as web's `areaFor(pathname)` names the same page: the header
 * shows that area's orbs. `name` is the route's name in its navigator (a tab's file, or a stacked
 * page's path such as `accounts/[id]` or `page/[key]`); `key` is a More page's key.
 */
export function orbAreaFor(name: string, key?: string): OrbArea {
  if (name in TAB_AREAS) {
    return TAB_AREAS[name] ?? "other";
  }
  if (name === "accounts" || name.startsWith("accounts/")) {
    return "accounts";
  }
  if (name === "profile" || name === "settings" || name.startsWith("settings/")) {
    return "settings";
  }
  // Group expenses is in the Budget menu, as web's areaFor has it.
  if (name === "split" || name.startsWith("split-costs/") || name.startsWith("plan-a-change/")) {
    return "budget";
  }
  // Business is in the Income menu, as web's areaFor has it.
  if (name === "business") {
    return "pay";
  }
  if (name === "page/[key]") {
    return (key && PAGE_AREAS[key]) || "other";
  }
  return "other";
}
