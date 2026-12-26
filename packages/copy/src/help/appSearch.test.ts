import { describe, expect, it } from "vite-plus/test";
import { APP_SEARCH, FIRST_ARTICLES } from "./appSearch.js";
import { HELP_ARTICLES, isHelpOpenTo } from "./articles.js";

describe("APP_SEARCH", () => {
  it.each([
    [0, "Nothing found"],
    [1, "1 result"],
    [2, "2 results"],
  ])("reads out %d as “%s”", (count, words) => {
    expect(APP_SEARCH.found(count)).toBe(words);
  });

  it("repeats what was typed where nothing matches, and in the message to us", () => {
    expect(APP_SEARCH.nothing("budgit")).toContain("“budgit”");
    expect(APP_SEARCH.missingMessage("budgit")).toContain("“budgit”");
  });

  it("names the page an answer opens", () => {
    expect(APP_SEARCH.open("Budget")).toBe("Open Budget");
  });
});

describe("FIRST_ARTICLES", () => {
  it("are all real articles", () => {
    const ids = new Set(HELP_ARTICLES.map(({ id }) => id));
    expect(FIRST_ARTICLES.filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe("isHelpOpenTo", () => {
  it("needs every area an article names to be open", () => {
    const article = { feature: "appColours", alsoNeeds: "plus" } as const;
    expect(isHelpOpenTo(article, (key) => key === "appColours")).toBe(false);
    expect(isHelpOpenTo(article, () => true)).toBe(true);
    expect(isHelpOpenTo({}, () => false)).toBe(true);
  });
});
