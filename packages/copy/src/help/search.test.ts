import { describe, expect, it } from "vite-plus/test";
import { HELP_ARTICLES } from "./articles.js";
import { createHelpSearch } from "./search.js";

const search = createHelpSearch(HELP_ARTICLES);
const first = (typed: string) => search(typed)[0]?.id;

describe("createHelpSearch", () => {
  it.each([
    ["emergency fund", "change-your-breathing-room"],
    ["rainy day", "change-your-breathing-room"],
    ["direct debit", "add-a-bill"],
    ["add rent", "add-a-bill"],
    ["salary", "see-your-take-home-pay"],
    ["wages after tax", "see-your-take-home-pay"],
    ["self employed tax", "add-self-assessment-records"],
    ["export to excel", "download-your-data"],
    ["back up my data", "download-your-data"],
    ["how do i change my email", "change-your-email"],
    ["face id", "use-app-lock"],
    ["delete my flump account", "delete-your-account"],
    ["close old bank account", "close-an-account"],
    ["update my balances", "do-your-monthly-check-in"],
    ["hide a page", "choose-what-you-see"],
    ["add a savings account", "add-an-account"],
    ["getting started", "set-up-flump"],
  ])("finds %s", (typed, id) => {
    expect(first(typed)).toBe(id);
  });

  it("forgives a typing error", () => {
    expect(first("breathing rom")).toBe("change-your-breathing-room");
    expect(first("emergancy fund")).toBe("change-your-breathing-room");
  });

  it("finds an article while its word is still being typed", () => {
    expect(first("breath")).toBe("change-your-breathing-room");
  });

  it("finds nothing for words Flump has no article on, for little words and for no words", () => {
    expect(search("crypto wallet")).toEqual([]);
    expect(search("how do i")).toEqual([]);
    expect(search("  ")).toEqual([]);
  });

  it("searches only the articles it was given", () => {
    const one = createHelpSearch(HELP_ARTICLES.filter((article) => article.id === "add-a-bill"));
    expect(one("salary")).toEqual([]);
    expect(one("rent").map((article) => article.id)).toEqual(["add-a-bill"]);
  });
});
