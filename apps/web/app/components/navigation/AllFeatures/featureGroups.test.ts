// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { featureGroups } from "./featureGroups";

const ALL = ["budget", "pay", "savings", "pension", "debt", "mortgage", "sa", "invoicing"];

const keysOf = (groups: ReturnType<typeof featureGroups>) =>
  groups.flatMap(({ pages }) => pages.map(({ key }) => key));

const groupOf = (groups: ReturnType<typeof featureGroups>, key: string) =>
  groups.find((group) => group.key === key)?.pages.map((page) => page.key);

describe("featureGroups", () => {
  it("starts with Home and Accounts and ends with the person's own pages", () => {
    const groups = featureGroups(ALL);
    expect(groups[0]?.pages.slice(0, 2).map(({ key }) => key)).toEqual(["home", "accounts"]);
    expect(groupOf(groups, "yourAccount")).toEqual(["profile", "settings"]);
    expect(groups.at(-1)?.key).toBe("yourAccount");
  });

  it("gives every page a route and an icon, and lists none twice", () => {
    const pages = featureGroups(ALL).flatMap((group) => group.pages);
    expect(pages.filter(({ route, icon }) => !route || !icon)).toEqual([]);
    expect(new Set(pages.map(({ route }) => route)).size).toBe(pages.length);
  });

  it("has no Profile or Settings in an example, only Connect AI while it is open", () => {
    const open = featureGroups(ALL, { features: ["connectAi"], isExample: true });
    expect(groupOf(open, "yourAccount")).toEqual(["connectAi"]);
    expect(groupOf(featureGroups(ALL, { features: [], isExample: true }), "yourAccount")).toBe(
      undefined,
    );
  });

  it("leaves out a page the person has switched off, and keeps the rest", () => {
    expect(keysOf(featureGroups(ALL))).toContain("mortgage");
    const fewer = keysOf(featureGroups(["budget"]));
    expect(fewer).not.toContain("mortgage");
    expect(fewer).toEqual(expect.arrayContaining(["home", "accounts", "budget", "settings"]));
  });

  it("puts an area left with one page under Everyday, with no group of its own", () => {
    const groups = featureGroups(["budget", "savings"]);
    expect(groupOf(groups, "everyday")).toEqual(expect.arrayContaining(["budget", "savings"]));
    expect(groupOf(groups, "savingsAndPension")).toBeUndefined();
  });

  it("marks a page whose area is not open yet, in an area and in the tools alike", () => {
    const soon = featureGroups(ALL, { features: [] })
      .flatMap((group) => group.pages)
      .filter(({ comingSoon }) => comingSoon)
      .map(({ key }) => key);
    expect(soon).toEqual(expect.arrayContaining(["accounts", "savings", "tools"]));
    expect(soon).not.toContain("home");
    expect(soon).not.toContain("settings");
  });

  it("leaves out what is written for the UK for a person elsewhere", () => {
    const elsewhere = keysOf(featureGroups(ALL, { country: "IE" }));
    expect(elsewhere).not.toContain("learn");
    expect(elsewhere).not.toContain("moneyHelp");
    expect(keysOf(featureGroups(ALL, { country: "GB" }))).toEqual(
      expect.arrayContaining(["learn", "moneyHelp"]),
    );
  });
});
