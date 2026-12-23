import { orbAreaFor } from "./orbArea";

describe("orbAreaFor", () => {
  it.each([
    ["index", undefined, "home"],
    ["accounts", undefined, "accounts"],
    ["budget", undefined, "budget"],
    ["pay", undefined, "pay"],
    ["tax", undefined, "pay"],
    ["savings", undefined, "savings"],
    ["pension", undefined, "pension"],
    ["retirement", undefined, "pension"],
    ["debt", undefined, "debt"],
    ["mortgage", undefined, "mortgage"],
    ["more", undefined, "other"],
    ["accounts/history", undefined, "accounts"],
    ["accounts/[id]", undefined, "accounts"],
    ["accounts/[id]/edit", undefined, "accounts"],
    ["accounts/new", undefined, "accounts"],
    ["profile", undefined, "settings"],
    ["settings/index", undefined, "settings"],
    ["settings/delete-account", undefined, "settings"],
    ["split", undefined, "budget"],
    ["split-costs/index", undefined, "budget"],
    ["split-costs/[id]", undefined, "budget"],
    ["page/[key]", "splitCosts", "budget"],
    ["business", undefined, "pay"],
    ["page/[key]", "business", "pay"],
    ["page/[key]", "debt", "debt"],
    ["page/[key]", "mortgage", "mortgage"],
    ["page/[key]", "mortgage-estimates", "mortgage"],
    ["page/[key]", "takeHome", "pay"],
    ["page/[key]", "invoicing", "pay"],
    ["page/[key]", "retirement", "pension"],
    ["page/[key]", "connectAi", "settings"],
    ["page/[key]", "tools", "other"],
    ["page/[key]", undefined, "other"],
    ["check-in", undefined, "other"],
    ["+not-found", undefined, "other"],
  ] as const)("%s (%s) is %s, as web's areaFor names the same page", (name, key, area) => {
    expect(orbAreaFor(name, key)).toBe(area);
  });
});
